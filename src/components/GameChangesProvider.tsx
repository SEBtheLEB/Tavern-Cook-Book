import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { GoogleAccountUser, LoreEntry } from "../types";
import { loadGoogleCredential } from "../utils/accessControl";
import {
  bytesToBase64,
  classifyGameChangesError,
  compareEntryWithGame,
  countWaitingChanges,
  createGameChangesClient,
  type GameChangesClient,
  findCatalogueEntry,
  GAME_CHANGE_PART_LABELS,
  GameChangesError,
  gameChangesProblemMessage,
  isValueRemembered,
  loadGameChangeMemory,
  partValue,
  planEntryProposals,
  rememberValue,
  saveGameChangeMemory,
  subscribeLinkedEntryEdits,
  type Catalogue,
  type ChangeRequest,
  type GameChangeMemory,
  type GameChangePart,
  type LinkedEntryEdit,
  type SkippedPart
} from "../utils/gameChanges";
import {
  canOfferDriveSignIn,
  connectDriveForIcon,
  ICON_UNREADABLE_MESSAGE,
  IconReadError,
  prepareIconFromFile,
  prepareIconFromUrl,
  type PreparedIcon
} from "../utils/gameIconBytes";
import { Icon } from "./Icon";

export type GameChangesStatus = "off" | "loading" | "ready" | "notSetUp" | "signedOut" | "error";
export type CatalogueState = "idle" | "loading" | "ready" | "error";
export type GameChangeParts = Partial<Record<GameChangePart, boolean>>;

export interface SendEntryResult {
  sent: ChangeRequest[];
  skipped: SkippedPart[];
  // Set when the icon could not be read from where it is stored; the caller offers a file input.
  iconProblem: string;
  error: string;
}

export interface GameChangesContextValue {
  // False in read-only views, the hosted viewer and the Workshop Offline Preview: nothing here may call the network.
  available: boolean;
  status: GameChangesStatus;
  message: string;
  viewer: { email: string; name: string; isAdmin: boolean };
  catalogue: Catalogue | null;
  catalogueState: CatalogueState;
  requests: ChangeRequest[];
  waitingCount: number;
  refreshing: boolean;
  loadedAt: number;
  // A short line per request id, shown on its card (for example after someone else changed it first).
  notices: Record<string, string>;
  memory: GameChangeMemory;
  ensureCatalogue: () => void;
  refresh: (options?: { catalogue?: boolean }) => Promise<void>;
  blobUrl: (sha256: string) => string;
  // The calls themselves, for pages that use the rest of the contract (art requests, the library). Null when off.
  client: GameChangesClient | null;
  sendEntryChanges: (entry: LoreEntry, parts: GameChangeParts, options?: { iconFile?: File | null }) => Promise<SendEntryResult>;
  decide: (request: ChangeRequest, decision: "accept" | "decline", options?: { note?: string; force?: boolean }) => Promise<boolean>;
  withdraw: (request: ChangeRequest) => Promise<boolean>;
  openPage: () => void;
}

const noop = () => {};
const offResult: SendEntryResult = { sent: [], skipped: [], iconProblem: "", error: gameChangesProblemMessage("off") };

const OFF_CONTEXT: GameChangesContextValue = {
  available: false,
  status: "off",
  message: gameChangesProblemMessage("off"),
  viewer: { email: "", name: "", isAdmin: false },
  catalogue: null,
  catalogueState: "idle",
  requests: [],
  waitingCount: 0,
  refreshing: false,
  loadedAt: 0,
  notices: {},
  memory: {},
  ensureCatalogue: noop,
  refresh: async () => {},
  blobUrl: () => "",
  client: null,
  sendEntryChanges: async () => offResult,
  decide: async () => false,
  withdraw: async () => false,
  openPage: noop
};

const GameChangesContext = createContext<GameChangesContextValue>(OFF_CONTEXT);

export function useGameChanges() {
  return useContext(GameChangesContext);
}

interface GameChangesProviderProps {
  // The app shell decides this: signed in, allowed to edit, secure session ready, and not a
  // read-only, hosted-viewer or Workshop-offline view.
  enabled: boolean;
  currentUser: GoogleAccountUser | null;
  onOpenPage?: () => void;
  children: ReactNode;
}

interface SavePrompt {
  entry: LoreEntry;
  parts: Record<GameChangePart, boolean>;
  phase: "ask" | "sending" | "needsFile" | "done" | "error";
  message: string;
}

const BACKGROUND_REFRESH_MS = 5 * 60 * 1000;
const FOCUS_REFRESH_MIN_GAP_MS = 30 * 1000;
const PROMPT_DELAY_MS = 1200;

const partsList = (parts: GameChangeParts) =>
  (["icon", "name", "description"] as GameChangePart[]).filter((part) => parts[part]);

const describeParts = (parts: GameChangeParts) => {
  const words = partsList(parts).map((part) => GAME_CHANGE_PART_LABELS[part].toLowerCase());
  if (!words.length) return "change";
  return words.length === 1 ? words[0] : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
};

export function GameChangesProvider({ enabled, currentUser, onOpenPage, children }: GameChangesProviderProps) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const client = useMemo(
    () => createGameChangesClient({ disabled: () => !enabledRef.current, getCredential: loadGoogleCredential }),
    []
  );

  const [status, setStatus] = useState<GameChangesStatus>(enabled ? "loading" : "off");
  const [message, setMessage] = useState("");
  const [serverRole, setServerRole] = useState("");
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [catalogueState, setCatalogueState] = useState<CatalogueState>("idle");
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loadedAt, setLoadedAt] = useState(0);
  const [notices, setNotices] = useState<Record<string, string>>({});
  const [memory, setMemory] = useState<GameChangeMemory>(() => loadGameChangeMemory());
  const [prompts, setPrompts] = useState<SavePrompt[]>([]);

  const requestsRef = useRef(requests);
  requestsRef.current = requests;
  const catalogueRef = useRef(catalogue);
  catalogueRef.current = catalogue;
  const memoryRef = useRef(memory);
  memoryRef.current = memory;
  const statusRef = useRef(status);
  statusRef.current = status;
  const loadedAtRef = useRef(0);
  const refreshInFlight = useRef<Promise<void> | null>(null);
  const catalogueInFlight = useRef<Promise<Catalogue | null> | null>(null);
  const infoLoadedRef = useRef(false);
  const pendingEditsRef = useRef(new Map<string, LinkedEntryEdit>());
  const promptTimerRef = useRef<number | null>(null);

  const viewerEmail = (currentUser?.email || "").trim().toLowerCase();
  const isAdmin = (serverRole || currentUser?.role || "") === "admin";

  const updateMemory = useCallback((updater: (current: GameChangeMemory) => GameChangeMemory) => {
    const next = updater(memoryRef.current);
    memoryRef.current = next;
    setMemory(next);
    saveGameChangeMemory(next);
  }, []);

  const applyProblem = useCallback((error: unknown) => {
    const problem = classifyGameChangesError(error);
    const serverMessage = error instanceof GameChangesError && !error.generic ? error.message : "";
    if (problem === "notSetUp") setStatus("notSetUp");
    else if (problem === "signedOut") setStatus("signedOut");
    else if (problem === "off") setStatus("off");
    else setStatus("error");
    setMessage(gameChangesProblemMessage(problem, serverMessage));
  }, []);

  const loadCatalogue = useCallback((force = false) => {
    if (!enabledRef.current) return Promise.resolve(null);
    if (catalogueInFlight.current) return catalogueInFlight.current;
    if (!force && catalogueRef.current) return Promise.resolve(catalogueRef.current);
    setCatalogueState((current) => (current === "ready" ? current : "loading"));
    const run = client.catalogue()
      .then((next) => {
        catalogueRef.current = next;
        setCatalogue(next);
        setCatalogueState("ready");
        return next;
      })
      .catch((error) => {
        setCatalogueState(catalogueRef.current ? "ready" : "error");
        const problem = classifyGameChangesError(error);
        if (problem === "notSetUp" || problem === "signedOut") applyProblem(error);
        return catalogueRef.current;
      })
      .finally(() => {
        catalogueInFlight.current = null;
      });
    catalogueInFlight.current = run;
    return run;
  }, [applyProblem, client]);

  const refresh = useCallback((options: { catalogue?: boolean } = {}) => {
    if (!enabledRef.current) return Promise.resolve();
    if (refreshInFlight.current) return refreshInFlight.current;
    setRefreshing(true);
    const run = (async () => {
      try {
        if (!infoLoadedRef.current) {
          const info = await client.info();
          infoLoadedRef.current = true;
          setServerRole(info.user.role);
        }
        const next = await client.list({ limit: 200 });
        requestsRef.current = next;
        setRequests(next);
        setStatus("ready");
        setMessage("");
        loadedAtRef.current = Date.now();
        setLoadedAt(loadedAtRef.current);
        if (options.catalogue) await loadCatalogue(true);
      } catch (error) {
        applyProblem(error);
      } finally {
        refreshInFlight.current = null;
        setRefreshing(false);
      }
    })();
    refreshInFlight.current = run;
    return run;
  }, [applyProblem, client, loadCatalogue]);

  // Load when the feature switches on, then keep the waiting count fresh in the background.
  useEffect(() => {
    if (!enabled) {
      setStatus("off");
      setMessage("");
      setRequests([]);
      setCatalogue(null);
      setCatalogueState("idle");
      setNotices({});
      setPrompts([]);
      infoLoadedRef.current = false;
      loadedAtRef.current = 0;
      return;
    }
    setStatus("loading");
    void refresh();
    const refreshIfStale = () => {
      if (document.visibilityState !== "visible") return;
      if (statusRef.current === "notSetUp") return;
      if (Date.now() - loadedAtRef.current < FOCUS_REFRESH_MIN_GAP_MS) return;
      void refresh();
    };
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible" && statusRef.current !== "notSetUp") void refresh();
    }, BACKGROUND_REFRESH_MS);
    window.addEventListener("focus", refreshIfStale);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshIfStale);
    };
  }, [enabled, refresh, viewerEmail]);

  const ensureCatalogue = useCallback(() => {
    if (!enabledRef.current || catalogueRef.current || catalogueInFlight.current) return;
    if (statusRef.current === "notSetUp" || statusRef.current === "signedOut") return;
    void loadCatalogue();
  }, [loadCatalogue]);

  const replaceRequest = useCallback((next: ChangeRequest) => {
    const current = requestsRef.current;
    const merged = current.some((request) => request.id === next.id)
      ? current.map((request) => (request.id === next.id ? next : request))
      : [next, ...current];
    requestsRef.current = merged;
    setRequests(merged);
  }, []);

  const setNotice = useCallback((id: string, text: string) => {
    setNotices((current) => {
      if (!text) {
        if (!(id in current)) return current;
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: text };
    });
  }, []);

  // Runs one state change. A 409 means someone else got there first: show the card's real state.
  const transition = useCallback(async (request: ChangeRequest, run: () => Promise<ChangeRequest>) => {
    if (!enabledRef.current) return false;
    setNotice(request.id, "");
    try {
      replaceRequest(await run());
      void refresh();
      return true;
    } catch (error) {
      const problem = classifyGameChangesError(error);
      if (problem === "conflict") {
        const current = error instanceof GameChangesError ? error.request : null;
        if (current) replaceRequest(current);
        else {
          try {
            replaceRequest(await client.get(request.id));
          } catch {
            void refresh();
          }
        }
        setNotice(request.id, "This change was updated by someone else a moment ago. Here is where it stands now.");
        return false;
      }
      if (problem === "signedOut" || problem === "notSetUp") applyProblem(error);
      setNotice(request.id, gameChangesProblemMessage(problem, error instanceof GameChangesError && !error.generic ? error.message : ""));
      return false;
    }
  }, [applyProblem, client, refresh, replaceRequest, setNotice]);

  const decide = useCallback<GameChangesContextValue["decide"]>(
    (request, decision, options = {}) => transition(request, () => client.decide({
      id: request.id,
      decision,
      ifRevision: request.revision,
      note: options.note,
      force: options.force
    })),
    [client, transition]
  );

  const withdraw = useCallback<GameChangesContextValue["withdraw"]>(
    (request) => transition(request, () => client.withdraw(request.id, request.revision)),
    [client, transition]
  );

  const sendEntryChanges = useCallback<GameChangesContextValue["sendEntryChanges"]>(async (entry, parts, options = {}) => {
    const result: SendEntryResult = { sent: [], skipped: [], iconProblem: "", error: "" };
    if (!enabledRef.current) return { ...result, error: gameChangesProblemMessage("off") };
    const currentCatalogue = catalogueRef.current || await loadCatalogue();
    const catalogueEntry = findCatalogueEntry(currentCatalogue, entry.gameLink);
    if (!currentCatalogue || !catalogueEntry) {
      return {
        ...result,
        error: currentCatalogue
          ? "This entry's game item is no longer in the game's published list. Link it again first."
          : "The game's item list hasn't been published from STL Workshop yet."
      };
    }

    try {
      const diff = compareEntryWithGame(entry, catalogueEntry, currentCatalogue.targets);
      let icon: PreparedIcon | null = null;
      if (parts.icon && !diff.icon.blocked) {
        try {
          if (options.iconFile) icon = await prepareIconFromFile(options.iconFile, diff.icon.limits);
          else if (diff.icon.proposedUrl) icon = await prepareIconFromUrl(diff.icon.proposedUrl, diff.icon.limits);
          else result.iconProblem = "This entry has no icon image yet. Choose the image file to send.";
        } catch (error) {
          result.iconProblem = error instanceof IconReadError ? error.message : ICON_UNREADABLE_MESSAGE;
        }
      }

      const plan = planEntryProposals({
        entry,
        catalogueEntry,
        targets: currentCatalogue.targets,
        parts,
        icon: icon ? { sha256: icon.sha256, bytes: icon.bytes.length } : null,
        waiting: requestsRef.current
      });
      result.skipped = plan.skipped;

      for (const proposal of plan.proposals) {
        const fileChange = proposal.changes.find((change) => change.kind === "file");
        if (fileChange && icon) {
          const missing = await client.blobHas([icon.sha256]);
          if (missing.includes(icon.sha256)) {
            await client.blobPut({ sha256: icon.sha256, mediaType: "image/png", base64: bytesToBase64(icon.bytes) });
          }
        }
        const answer = await client.propose(proposal);
        result.sent.push(answer.request);
        replaceRequest(answer.request);
      }

      // Remember what was dealt with so the same value is not offered again.
      const handled = new Set<GameChangePart>();
      plan.skipped.forEach((item) => {
        if (item.reason !== "blocked") handled.add(item.part);
      });
      result.sent.forEach((request) => request.changes.forEach((change) => {
        if (change.kind === "file") handled.add("icon");
        else if (change.kind === "json-fields") Object.keys(change.set).forEach((field) => {
          if (field === "name" || field === "description") handled.add(field);
        });
      }));
      if (handled.size) {
        updateMemory((current) => {
          let next = current;
          handled.forEach((part) => {
            const value = partValue(entry, part);
            if (value) next = rememberValue(next, entry.id, part, value);
          });
          return next;
        });
      }
      if (result.sent.length) void refresh();
    } catch (error) {
      const problem = classifyGameChangesError(error);
      if (problem === "signedOut" || problem === "notSetUp") applyProblem(error);
      result.error = gameChangesProblemMessage(problem, error instanceof GameChangesError && !error.generic ? error.message : "");
    }
    return result;
  }, [applyProblem, client, loadCatalogue, refresh, replaceRequest, updateMemory]);

  // After a linked entry is saved with a new icon, name or description: offer to send it. Never automatic.
  useEffect(() => {
    if (!enabled) return;
    const flush = async () => {
      promptTimerRef.current = null;
      const edits = [...pendingEditsRef.current.values()];
      pendingEditsRef.current.clear();
      if (!edits.length || !enabledRef.current) return;
      if (statusRef.current === "notSetUp" || statusRef.current === "signedOut") return;
      const currentCatalogue = catalogueRef.current || await loadCatalogue();
      if (!currentCatalogue || !enabledRef.current) return;
      const nextPrompts: SavePrompt[] = [];
      edits.forEach(({ entry, changed }) => {
        const catalogueEntry = findCatalogueEntry(currentCatalogue, entry.gameLink);
        if (!catalogueEntry) return;
        const diff = compareEntryWithGame(entry, catalogueEntry, currentCatalogue.targets);
        const fresh = (part: GameChangePart) => !isValueRemembered(memoryRef.current, entry.id, part, partValue(entry, part));
        const parts = {
          icon: changed.icon && !diff.icon.blocked && Boolean(diff.icon.proposedUrl) && fresh("icon"),
          name: changed.name && diff.name.differs && fresh("name"),
          description: changed.description && diff.description.differs && fresh("description")
        };
        if (parts.icon || parts.name || parts.description) {
          nextPrompts.push({ entry, parts, phase: "ask", message: "" });
        }
      });
      if (!nextPrompts.length) return;
      setPrompts((current) => {
        const busy = new Set(current.filter((prompt) => prompt.phase === "sending").map((prompt) => prompt.entry.id));
        const incoming = nextPrompts.filter((prompt) => !busy.has(prompt.entry.id));
        const replaced = new Set(incoming.map((prompt) => prompt.entry.id));
        return [...current.filter((prompt) => !replaced.has(prompt.entry.id)), ...incoming].slice(-3);
      });
    };
    const unsubscribe = subscribeLinkedEntryEdits((edits) => {
      edits.forEach((edit) => {
        const earlier = pendingEditsRef.current.get(edit.entry.id);
        pendingEditsRef.current.set(edit.entry.id, {
          entry: edit.entry,
          changed: {
            icon: edit.changed.icon || Boolean(earlier?.changed.icon),
            name: edit.changed.name || Boolean(earlier?.changed.name),
            description: edit.changed.description || Boolean(earlier?.changed.description)
          }
        });
      });
      if (promptTimerRef.current) window.clearTimeout(promptTimerRef.current);
      promptTimerRef.current = window.setTimeout(() => void flush(), PROMPT_DELAY_MS);
    });
    return () => {
      unsubscribe();
      if (promptTimerRef.current) window.clearTimeout(promptTimerRef.current);
      promptTimerRef.current = null;
      pendingEditsRef.current.clear();
    };
  }, [enabled, loadCatalogue]);

  const updatePrompt = useCallback((entryId: string, patch: Partial<SavePrompt> | null) => {
    setPrompts((current) => patch
      ? current.map((prompt) => (prompt.entry.id === entryId ? { ...prompt, ...patch } : prompt))
      : current.filter((prompt) => prompt.entry.id !== entryId));
  }, []);

  const dismissPrompt = useCallback((prompt: SavePrompt) => {
    // "Not now" is remembered for these exact values, so the same save is not asked about twice.
    updateMemory((current) => {
      let next = current;
      partsList(prompt.parts).forEach((part) => {
        const value = partValue(prompt.entry, part);
        if (value) next = rememberValue(next, prompt.entry.id, part, value);
      });
      return next;
    });
    updatePrompt(prompt.entry.id, null);
  }, [updateMemory, updatePrompt]);

  const sendPrompt = useCallback(async (prompt: SavePrompt, iconFile?: File | null) => {
    const entryId = prompt.entry.id;
    updatePrompt(entryId, { phase: "sending", message: "" });
    const parts = iconFile ? { icon: true } : prompt.parts;
    const result = await sendEntryChanges(prompt.entry, parts, { iconFile });
    if (result.error) {
      updatePrompt(entryId, { phase: "error", message: result.error });
      return;
    }
    if (result.iconProblem) {
      updatePrompt(entryId, {
        phase: "needsFile",
        parts: { icon: true, name: false, description: false },
        message: result.sent.length ? `The ${describeParts({ ...prompt.parts, icon: false })} was sent. ${result.iconProblem}` : result.iconProblem
      });
      return;
    }
    const sentText = result.sent.length
      ? "Sent. Waiting for approval."
      : result.skipped[0]?.message || "Nothing needed sending.";
    updatePrompt(entryId, { phase: "done", message: sentText });
    window.setTimeout(() => updatePrompt(entryId, null), 6000);
  }, [sendEntryChanges, updatePrompt]);

  const onOpenPageRef = useRef(onOpenPage);
  onOpenPageRef.current = onOpenPage;
  const openPage = useCallback(() => onOpenPageRef.current?.(), []);

  const value = useMemo<GameChangesContextValue>(() => {
    if (!enabled) return OFF_CONTEXT;
    return {
      available: true,
      status,
      message,
      viewer: { email: viewerEmail, name: currentUser?.name || "", isAdmin },
      catalogue,
      catalogueState,
      requests,
      waitingCount: countWaitingChanges(requests),
      refreshing,
      loadedAt,
      notices,
      memory,
      ensureCatalogue,
      refresh,
      blobUrl: client.blobUrl,
      client,
      sendEntryChanges,
      decide,
      withdraw,
      openPage
    };
  }, [
    enabled, status, message, viewerEmail, currentUser?.name, isAdmin, catalogue, catalogueState, requests, refreshing,
    loadedAt, notices, memory, ensureCatalogue, refresh, client, sendEntryChanges, decide, withdraw, openPage
  ]);

  return (
    <GameChangesContext.Provider value={value}>
      {children}
      {enabled && prompts.length > 0 && (
        <div className="game-change-prompts" role="status" aria-live="polite">
          {prompts.map((prompt) => (
            <SavePromptCard
              key={prompt.entry.id}
              prompt={prompt}
              onSend={(file) => void sendPrompt(prompt, file)}
              onDismiss={() => dismissPrompt(prompt)}
              onClose={() => updatePrompt(prompt.entry.id, null)}
              onOpenPage={() => {
                updatePrompt(prompt.entry.id, null);
                openPage();
              }}
            />
          ))}
        </div>
      )}
    </GameChangesContext.Provider>
  );
}

function SavePromptCard({
  prompt,
  onSend,
  onDismiss,
  onClose,
  onOpenPage
}: {
  prompt: SavePrompt;
  onSend: (iconFile?: File | null) => void;
  onDismiss: () => void;
  onClose: () => void;
  onOpenPage: () => void;
}) {
  const what = describeParts(prompt.parts);
  const iconUrl = prompt.entry.media.iconImage || "";
  return (
    <div className="game-change-prompt">
      <div className="game-change-prompt-head">
        <Icon name="Gamepad2" className="h-4 w-4" />
        <strong>{prompt.entry.title}</strong>
        {(prompt.phase === "done" || prompt.phase === "error") && (
          <button className="game-change-prompt-close" onClick={onClose} aria-label="Close">
            <Icon name="X" className="h-4 w-4" />
          </button>
        )}
      </div>
      {prompt.phase === "ask" && (
        <>
          <p>You changed the {what}. Send to the game for approval?</p>
          <div className="game-change-prompt-actions">
            <button className="button-frame rounded px-3 py-1.5 text-sm" onClick={() => onSend()}>Send</button>
            <button className="tab-frame rounded px-3 py-1.5 text-sm" onClick={onDismiss}>Not now</button>
          </div>
        </>
      )}
      {prompt.phase === "sending" && <p>Sending the {what} for approval…</p>}
      {prompt.phase === "needsFile" && (
        <>
          <p>{prompt.message}</p>
          <IconFileFallback imageUrl={iconUrl} onFile={(file) => onSend(file)} onRetry={() => onSend()} />
          <div className="game-change-prompt-actions">
            <button className="tab-frame rounded px-3 py-1.5 text-sm" onClick={onDismiss}>Not now</button>
          </div>
        </>
      )}
      {prompt.phase === "done" && (
        <>
          <p>{prompt.message}</p>
          <div className="game-change-prompt-actions">
            <button className="tab-frame rounded px-3 py-1.5 text-sm" onClick={onOpenPage}>See game changes</button>
          </div>
        </>
      )}
      {prompt.phase === "error" && (
        <>
          <p>{prompt.message}</p>
          <div className="game-change-prompt-actions">
            <button className="button-frame rounded px-3 py-1.5 text-sm" onClick={() => onSend()}>Try again</button>
          </div>
        </>
      )}
    </div>
  );
}

// Shown when the icon's bytes could not be read from where the image is stored.
export function IconFileFallback({
  imageUrl,
  busy = false,
  onFile,
  onRetry
}: {
  imageUrl: string;
  busy?: boolean;
  onFile: (file: File) => void;
  onRetry: () => void;
}) {
  const [connecting, setConnecting] = useState(false);
  const [driveMessage, setDriveMessage] = useState("");
  const offerDrive = canOfferDriveSignIn(imageUrl);
  return (
    <div className="game-icon-fallback">
      <label className={`tab-frame rounded px-3 py-1.5 text-sm ${busy ? "is-busy" : ""}`}>
        <Icon name="Upload" className="h-4 w-4" />
        Choose image file
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          disabled={busy}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) onFile(file);
          }}
        />
      </label>
      {offerDrive && (
        <button
          className="tab-frame rounded px-3 py-1.5 text-sm"
          disabled={busy || connecting}
          onClick={() => {
            setConnecting(true);
            setDriveMessage("");
            connectDriveForIcon()
              .then(() => onRetry())
              .catch((error) => setDriveMessage(error instanceof Error ? error.message : "Google Drive sign-in did not finish."))
              .finally(() => setConnecting(false));
          }}
        >
          {connecting ? "Connecting…" : "Connect Google Drive and retry"}
        </button>
      )}
      {driveMessage && <small>{driveMessage}</small>}
    </div>
  );
}
