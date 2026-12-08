import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { LoreEntry } from "../types";
import {
  changeActionsFor,
  changeFieldLabel,
  changeSection,
  changeStateShortLabel,
  describeChangeState,
  describeHistoryEvent,
  fileNameFromPath,
  formatChangeDateTime,
  groupChangeRequests,
  historyEventNote,
  personLabel,
  type Catalogue,
  type ChangeRequest,
  type FileChange,
  type GameChange,
  type JsonFieldsChange,
  type SpriteSheetChange
} from "../utils/gameChanges";
import { useGameChanges } from "./GameChangesProvider";
import { Icon } from "./Icon";
import { WorkshopArtSection } from "./WorkshopArtSection";

interface GameChangesPageProps {
  entries: LoreEntry[];
  onOpenEntry: (entry: LoreEntry) => void;
}

const PAGE_REFRESH_MS = 30 * 1000;
const HISTORY_STEP = 20;

export function GameChangesPage({ entries, onOpenEntry }: GameChangesPageProps) {
  const game = useGameChanges();
  const { available, refresh, ensureCatalogue } = game;
  const [historyShown, setHistoryShown] = useState(HISTORY_STEP);

  // Refresh on open, when the window gets focus again, and every 30 seconds while the page is visible.
  useEffect(() => {
    if (!available) return;
    void refresh({ catalogue: true });
    ensureCatalogue();
    const refreshVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    const interval = window.setInterval(refreshVisible, PAGE_REFRESH_MS);
    window.addEventListener("focus", refreshVisible);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisible);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [available, refresh, ensureCatalogue]);

  const groups = useMemo(() => groupChangeRequests(game.requests), [game.requests]);
  const entriesById = useMemo(() => new Map(entries.map((entry) => [entry.id, entry] as const)), [entries]);
  const showLists = available && (game.status === "ready" || game.requests.length > 0);
  const calmMessage = !available
    ? game.message
    : game.status === "notSetUp" || game.status === "signedOut" || game.status === "error"
      ? game.message
      : "";

  const renderCard = (request: ChangeRequest) => (
    <GameChangeCard
      key={request.id}
      request={request}
      catalogue={game.catalogue}
      originEntry={request.origin?.kind === "entry" ? entriesById.get(request.origin.id) || null : null}
      onOpenEntry={onOpenEntry}
    />
  );

  return (
    <div className="game-changes-page space-y-5 p-4 md:p-6">
      <section className="category-header-frame rounded p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em]" style={{ color: "var(--muted-ink)" }}>
              Tales of the Tavern
            </p>
            <h2 className="font-display text-4xl md:text-5xl">Game Changes</h2>
            <p className="mt-2 max-w-3xl leading-7" style={{ color: "var(--muted-ink)" }}>
              Icons, names, descriptions and sprite sheets sent from the Cook Book to the game. Nothing changes in the
              game until the owner accepts it, here or in STL Workshop. Both places show the same state.
            </p>
          </div>
          {available && (
            <div className="game-changes-refresh">
              <button
                className="tab-frame inline-flex items-center gap-2 rounded px-3 py-2 text-sm"
                disabled={game.refreshing}
                onClick={() => void refresh({ catalogue: true })}
              >
                <Icon name="RefreshCw" className={`h-4 w-4 ${game.refreshing ? "animate-spin" : ""}`} />
                Refresh
              </button>
              {game.loadedAt > 0 && <small>Checked {new Date(game.loadedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small>}
            </div>
          )}
        </div>
      </section>

      {calmMessage && (
        <section className="soft-panel rounded p-6 text-center">
          <Icon name={game.status === "signedOut" ? "LockKeyhole" : "Clock3"} className="mx-auto h-8 w-8" />
          <p className="mx-auto mt-3 max-w-2xl leading-7">{calmMessage}</p>
          {available && game.status === "error" && (
            <button className="button-frame mt-4 rounded px-4 py-2 text-sm" onClick={() => void refresh({ catalogue: true })}>
              Try again
            </button>
          )}
        </section>
      )}

      {available && game.status === "loading" && !game.requests.length && (
        <section className="soft-panel rounded p-6 text-center" style={{ color: "var(--muted-ink)" }}>
          Checking for game changes…
        </section>
      )}

      {showLists && (
        <>
          {game.status === "ready" && !game.catalogue && game.catalogueState !== "loading" && (
            <p className="game-changes-hint">
              The game's item list hasn't been published from STL Workshop yet, so entries can't be linked to game items for now.
            </p>
          )}

          <GameChangeSection
            title="Waiting for approval"
            count={groups.waiting.length}
            empty="Nothing is waiting for approval."
          >
            {groups.waiting.map(renderCard)}
          </GameChangeSection>

          <GameChangeSection
            title="Accepted, waiting for Workshop"
            count={groups.accepted.length}
            empty="Nothing is waiting to be applied."
          >
            {groups.accepted.map(renderCard)}
          </GameChangeSection>

          <GameChangeSection title="History" count={groups.history.length} empty="No finished changes yet.">
            {groups.history.slice(0, historyShown).map(renderCard)}
            {groups.history.length > historyShown && (
              <button className="tab-frame game-changes-more rounded px-3 py-2 text-sm" onClick={() => setHistoryShown((value) => value + HISTORY_STEP)}>
                Show older changes
              </button>
            )}
          </GameChangeSection>

          {game.status === "ready" && <WorkshopArtSection />}
        </>
      )}
    </div>
  );
}

function GameChangeSection({
  title,
  count,
  empty,
  children
}: {
  title: string;
  count: number;
  empty: string;
  children: ReactNode;
}) {
  return (
    <section className="game-changes-section">
      <header>
        <h3 className="font-display">{title}</h3>
        <span>{count}</span>
      </header>
      {count ? <div className="game-changes-list">{children}</div> : <p className="game-changes-empty">{empty}</p>}
    </section>
  );
}

function GameChangeCard({
  request,
  catalogue,
  originEntry,
  onOpenEntry
}: {
  request: ChangeRequest;
  catalogue: Catalogue | null;
  originEntry: LoreEntry | null;
  onOpenEntry: (entry: LoreEntry) => void;
}) {
  const game = useGameChanges();
  const actions = changeActionsFor(request, game.viewer);
  const [busy, setBusy] = useState("");
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState("");
  const [confirmingForce, setConfirmingForce] = useState(false);
  const notice = game.notices[request.id] || "";
  const waiting = changeSection(request.state) !== "history";

  // The card's state can change under it (another admin, Workshop); close any half-started step.
  useEffect(() => {
    setDeclining(false);
    setConfirmingForce(false);
    setBusy("");
  }, [request.revision, request.state]);

  const run = async (label: string, action: () => Promise<boolean>) => {
    setBusy(label);
    await action();
    setBusy("");
  };

  const hasActions = actions.accept || actions.decline || actions.applyAnyway || actions.withdraw;
  const decisionNote = request.decision?.note.trim() || "";

  return (
    <article className={`game-change-card is-${request.state}`}>
      <header className="game-change-card-head">
        <div>
          <h4 className="font-display">{request.title}</h4>
          <p>
            Sent by {personLabel(request.author)}
            {request.createdAt ? ` · ${formatChangeDateTime(request.createdAt)}` : ""}
          </p>
        </div>
        <span className={`game-change-pill is-${request.state}`}>{changeStateShortLabel(request.state)}</span>
      </header>

      <div className="game-change-body">
        {request.changes.map((change, index) => (
          <ChangePreview key={`${change.kind}:${change.path}:${index}`} change={change} request={request} catalogue={catalogue} />
        ))}
        {!request.changes.length && <p className="game-changes-empty">This change has nothing in it.</p>}
      </div>

      <p className="game-change-state">
        <Icon name={stateIcon(request)} className="h-4 w-4" />
        {describeChangeState(request)}
      </p>
      {request.state === "accepted" && decisionNote && <p className="game-change-note">Note: {decisionNote}</p>}
      {request.state === "conflicted" && request.applied?.detail && (
        <p className="game-change-note">{request.applied.detail}</p>
      )}
      {notice && <p className="game-change-notice">{notice}</p>}

      {hasActions && (
        <div className="game-change-actions">
          {actions.accept && !declining && (
            <button
              className="button-frame rounded px-4 py-2 text-sm"
              disabled={Boolean(busy)}
              onClick={() => void run("accept", () => game.decide(request, "accept"))}
            >
              {busy === "accept" ? "Accepting…" : "Accept"}
            </button>
          )}
          {actions.applyAnyway && !declining && !confirmingForce && (
            <button className="button-frame rounded px-4 py-2 text-sm" disabled={Boolean(busy)} onClick={() => setConfirmingForce(true)}>
              Apply anyway
            </button>
          )}
          {actions.applyAnyway && confirmingForce && (
            <span className="game-change-confirm">
              This replaces what is in the game now.
              <button
                className="button-frame rounded px-3 py-1.5 text-sm"
                disabled={Boolean(busy)}
                onClick={() => void run("force", () => game.decide(request, "accept", { force: true }))}
              >
                {busy === "force" ? "Applying…" : "Yes, apply it"}
              </button>
              <button className="tab-frame rounded px-3 py-1.5 text-sm" disabled={Boolean(busy)} onClick={() => setConfirmingForce(false)}>
                Cancel
              </button>
            </span>
          )}
          {actions.decline && !declining && !confirmingForce && (
            <button className="danger-button rounded border px-4 py-2 text-sm" disabled={Boolean(busy)} onClick={() => setDeclining(true)}>
              Decline
            </button>
          )}
          {actions.withdraw && !declining && !confirmingForce && (
            <button
              className="tab-frame rounded px-4 py-2 text-sm"
              disabled={Boolean(busy)}
              onClick={() => void run("withdraw", () => game.withdraw(request))}
            >
              {busy === "withdraw" ? "Withdrawing…" : "Withdraw"}
            </button>
          )}
          {declining && (
            <div className="game-change-decline">
              <label>
                <span>Note for {personLabel(request.author)} (optional)</span>
                <textarea
                  className="field rounded px-3 py-2"
                  value={note}
                  maxLength={500}
                  placeholder="Why it isn't going in, or what to change."
                  onChange={(event) => setNote(event.target.value)}
                />
              </label>
              <div>
                <button
                  className="danger-button rounded border px-4 py-2 text-sm"
                  disabled={Boolean(busy)}
                  onClick={() => void run("decline", () => game.decide(request, "decline", { note }))}
                >
                  {busy === "decline" ? "Declining…" : "Decline change"}
                </button>
                <button className="tab-frame rounded px-4 py-2 text-sm" disabled={Boolean(busy)} onClick={() => setDeclining(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {waiting && !game.viewer.isAdmin && !actions.withdraw && request.state === "pending" && (
        <p className="game-change-note">The owner decides on this one.</p>
      )}

      <details className="game-change-details">
        <summary>History and details</summary>
        {request.summary && <p>{request.summary}</p>}
        <ol>
          {request.history.map((event, index) => (
            <li key={`${event.at}:${index}`}>
              <time>{formatChangeDateTime(event.at)}</time>
              <span>
                {describeHistoryEvent(event)}
                {historyEventNote(event) ? ` — “${historyEventNote(event)}”` : ""}
              </span>
            </li>
          ))}
          {!request.history.length && <li><span>No history recorded.</span></li>}
        </ol>
        <dl>
          {request.changes.map((change, index) => (
            <div key={`${change.path}:${index}`}>
              <dt>{change.kind === "json-fields" ? "Game document" : "Game file"}</dt>
              <dd>{change.path}</dd>
            </div>
          ))}
          {request.origin?.label && (
            <div>
              <dt>Cook Book entry</dt>
              <dd>
                {request.origin.label}
                {originEntry && (
                  <button className="game-link-inline" onClick={() => onOpenEntry(originEntry)}>Open entry</button>
                )}
              </dd>
            </div>
          )}
        </dl>
      </details>
    </article>
  );
}

function stateIcon(request: ChangeRequest) {
  if (request.state === "applied") return "CircleCheck";
  if (request.state === "accepted") return "Clock3";
  if (request.state === "conflicted") return "CircleAlert";
  if (request.state === "pending") return "CircleDashed";
  return "Archive";
}

function ChangePreview({ change, request, catalogue }: { change: GameChange; request: ChangeRequest; catalogue: Catalogue | null }) {
  if (change.kind === "file") return <FileChangePreview change={change} request={request} catalogue={catalogue} />;
  if (change.kind === "sprite-sheet") return <SheetChangePreview change={change} request={request} catalogue={catalogue} />;
  return <TextChangePreview change={change} request={request} />;
}

// A sprite sheet for a clip: the sheet it replaces (when there was one) and the new one, with how it plays.
function SheetChangePreview({ change, request, catalogue }: { change: SpriteSheetChange; request: ChangeRequest; catalogue: Catalogue | null }) {
  const finished = changeSection(request.state) === "history";
  const { sheet } = change;
  // A sheet for a clip that already plays goes into a new file, so it has no earlier file to
  // show; the published list says whether the clip is there today.
  const clipListed = Boolean(catalogue?.animationSets.find((set) => set.id === sheet.set)?.clips.some((clip) => clip.id === sheet.clip));
  const noBaseLabel = finished ? "New file" : clipListed ? "Current sheet is in another file" : "New clip";
  return (
    <div className="game-change-sheet">
      <p>
        <strong>{sheet.set} · {sheet.clip}</strong>
        <span>
          {sheet.frameCount} frame{sheet.frameCount === 1 ? "" : "s"} of {sheet.frameWidth} × {sheet.frameHeight} at {sheet.fps} fps
          {sheet.loop ? ", looping" : ", plays once"}
        </span>
      </p>
      <div className="game-change-images">
        <figure>
          <BlobImage sha256={change.baseSha256 || ""} emptyLabel={change.baseSha256 ? "Picture not sent" : noBaseLabel} />
          <figcaption>{finished ? "Before" : "In the game now"}</figcaption>
        </figure>
        <Icon name="MoveRight" className="h-5 w-5" />
        <figure>
          {change.parts ? (
            <span className="game-change-image"><em>Large sheet ({Math.round(change.bytes / 1048576)} MB)</em></span>
          ) : (
            <BlobImage sha256={change.sha256} emptyLabel="No picture" />
          )}
          <figcaption>{request.state === "applied" ? "In the game" : "Proposed"}</figcaption>
        </figure>
      </div>
    </div>
  );
}

function BlobImage({ sha256, emptyLabel }: { sha256: string; emptyLabel: string }) {
  const { blobUrl } = useGameChanges();
  const [failed, setFailed] = useState(false);
  const src = sha256 ? blobUrl(sha256) : "";
  useEffect(() => setFailed(false), [src]);
  return (
    <span className="game-change-image">
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <em>{sha256 && failed ? "Picture not available" : emptyLabel}</em>
      )}
    </span>
  );
}

function FileChangePreview({ change, request, catalogue }: { change: FileChange; request: ChangeRequest; catalogue: Catalogue | null }) {
  const finished = changeSection(request.state) === "history";
  // While a change is waiting, "now" is what the game has today (from the published list);
  // once finished, the left picture is what the change was made against.
  const publishedNow = useMemo(() => {
    if (finished || !catalogue) return "";
    for (const entry of catalogue.entries) {
      const file = Object.values(entry.files).find((candidate) => candidate.path === change.path);
      if (file?.sha256) return file.sha256;
    }
    return "";
  }, [catalogue, change.path, finished]);
  const beforeSha = publishedNow || change.baseSha256 || "";
  const isImage = change.mediaType.startsWith("image/");

  if (!isImage) {
    return (
      <div className="game-change-file">
        <Icon name="Package" className="h-5 w-5" />
        <span>Replaces the game file “{fileNameFromPath(change.path)}”.</span>
      </div>
    );
  }

  return (
    <div className="game-change-images">
      <figure>
        <BlobImage sha256={beforeSha} emptyLabel="No icon yet" />
        <figcaption>{finished ? "Before" : "In the game now"}</figcaption>
      </figure>
      <Icon name="MoveRight" className="h-5 w-5" />
      <figure>
        <BlobImage sha256={change.sha256} emptyLabel="No picture" />
        <figcaption>{request.state === "applied" ? "In the game" : "Proposed"}</figcaption>
      </figure>
    </div>
  );
}

function TextChangePreview({ change, request }: { change: JsonFieldsChange; request: ChangeRequest }) {
  const applied = request.state === "applied";
  return (
    <div className="game-change-text-list">
      {Object.entries(change.set).map(([field, value]) => {
        const before = change.base[field];
        return (
          <div key={field} className="game-change-text">
            <strong>{changeFieldLabel(field)}</strong>
            <p><small>Before</small>{before === null || before === undefined || before === "" ? <em>Empty</em> : String(before)}</p>
            <p><small>{applied ? "In the game" : "Proposed"}</small>{String(value)}</p>
          </div>
        );
      })}
    </div>
  );
}
