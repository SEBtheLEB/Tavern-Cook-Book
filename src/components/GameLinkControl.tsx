import { useEffect, useMemo, useState } from "react";
import type { GameLink, LoreEntry } from "../types";
import {
  changeSection,
  compareEntryWithGame,
  findCatalogueEntry,
  GAME_CHANGE_PART_LABELS,
  GAME_PROJECT_ID,
  gameLinkFor,
  isItemLikeEntry,
  isValueRemembered,
  partValue,
  searchCatalogue,
  suggestCatalogueEntry,
  type CatalogueEntry,
  type GameChangePart
} from "../utils/gameChanges";
import { DriveAwareImage } from "./DriveAwareImage";
import { IconFileFallback, useGameChanges, type GameChangeParts, type SendEntryResult } from "./GameChangesProvider";
import { Icon } from "./Icon";

interface GameLinkControlProps {
  entry: LoreEntry;
  // "saved": the entry shown is the saved one, so its changes can be sent to the game.
  // "draft": the entry is being edited; the link can be changed, sending waits until it is saved.
  mode?: "saved" | "draft";
  // "panel" draws its own card; "plain" lets the page around it style the section (the Pantry detail panel).
  variant?: "panel" | "plain";
  onChangeLink: (link: GameLink | undefined) => void;
}

// The game's current picture for a catalogue entry, or a plain placeholder.
export function GameItemIcon({ entry, size = "md" }: { entry: CatalogueEntry | null; size?: "sm" | "md" }) {
  const { blobUrl } = useGameChanges();
  const [failed, setFailed] = useState(false);
  const sha256 = entry?.files.icon?.sha256 || "";
  const src = sha256 ? blobUrl(sha256) : "";
  useEffect(() => setFailed(false), [src]);
  return (
    <span className={`game-item-icon ${size === "sm" ? "is-small" : ""}`}>
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        <Icon name="Package" className="h-5 w-5" />
      )}
    </span>
  );
}

export function GameLinkControl({ entry, mode = "saved", variant = "panel", onChangeLink }: GameLinkControlProps) {
  const game = useGameChanges();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [sendOpen, setSendOpen] = useState(false);

  const relevant = Boolean(entry.gameLink) || isItemLikeEntry(entry);
  const shown = game.available && relevant;

  useEffect(() => {
    if (shown) game.ensureCatalogue();
  }, [shown, game.ensureCatalogue]);

  useEffect(() => {
    setPicking(false);
    setSendOpen(false);
    setQuery("");
  }, [entry.id]);

  const catalogue = game.catalogue;
  const linked = useMemo(() => findCatalogueEntry(catalogue, entry.gameLink), [catalogue, entry.gameLink]);
  const suggestion = useMemo(
    () => (!entry.gameLink && catalogue ? suggestCatalogueEntry(entry.title, catalogue.entries) : null),
    [catalogue, entry.gameLink, entry.title]
  );
  const results = useMemo(
    () => (picking && catalogue ? searchCatalogue(catalogue.entries, query) : []),
    [catalogue, picking, query]
  );
  const waitingForItem = useMemo(
    () => entry.gameLink
      ? game.requests.filter((request) =>
          changeSection(request.state) !== "history" &&
          request.subject?.kind === entry.gameLink?.kind &&
          request.subject?.id === entry.gameLink?.id
        ).length
      : 0,
    [entry.gameLink, game.requests]
  );

  if (!shown) return null;

  const link = (target: CatalogueEntry) => {
    onChangeLink(gameLinkFor(target, GAME_PROJECT_ID));
    setPicking(false);
    setQuery("");
  };

  const serviceMessage = game.status === "notSetUp" || game.status === "signedOut" ? game.message : "";
  const catalogueLoading = !catalogue && (game.catalogueState === "loading" || game.status === "loading");
  const noCatalogue = !catalogue && !catalogueLoading && !serviceMessage;

  return (
    <section className={`game-link-control ${variant === "panel" ? "soft-panel rounded p-4" : ""}`}>
      <div className="game-link-heading">
        <Icon name="Gamepad2" className="h-5 w-5" />
        <h3 className={variant === "panel" ? "font-display text-xl" : ""}>Game link</h3>
      </div>

      {entry.gameLink ? (
        <div className="game-link-row">
          <GameItemIcon entry={linked} />
          <div className="game-link-row-text">
            <strong>{linked?.label || entry.gameLink.label || "A game item"}</strong>
            <span>
              {linked
                ? "Linked to this item in the game."
                : catalogue
                  ? "This item is no longer in the game's published list."
                  : "Linked to an item in the game."}
            </span>
          </div>
        </div>
      ) : (
        <p className="game-link-empty">Not linked to anything in the game yet.</p>
      )}

      {serviceMessage && <p className="game-link-note">{serviceMessage}</p>}
      {catalogueLoading && <p className="game-link-note">Checking the game's item list…</p>}
      {noCatalogue && (
        <p className="game-link-note">The game's item list hasn't been published from STL Workshop yet.</p>
      )}

      {!entry.gameLink && suggestion && !picking && (
        <div className="game-link-suggestion">
          <GameItemIcon entry={suggestion} size="sm" />
          <span>Looks like <strong>{suggestion.label}</strong> in the game.</span>
          <button className="button-frame rounded px-3 py-1.5 text-sm" onClick={() => link(suggestion)}>Link</button>
        </div>
      )}

      <div className="game-link-actions">
        {catalogue && (
          <button className="tab-frame rounded px-3 py-1.5 text-sm" onClick={() => setPicking((value) => !value)}>
            <Icon name="Link2" className="h-4 w-4" />
            {picking ? "Close list" : entry.gameLink ? "Change" : suggestion ? "Choose another" : "Choose game item"}
          </button>
        )}
        {entry.gameLink && (
          <button
            className="tab-frame rounded px-3 py-1.5 text-sm"
            onClick={() => {
              onChangeLink(undefined);
              setSendOpen(false);
            }}
          >
            <Icon name="X" className="h-4 w-4" />
            Unlink
          </button>
        )}
        {entry.gameLink && linked && mode === "saved" && (
          <button className="button-frame rounded px-3 py-1.5 text-sm" onClick={() => setSendOpen((value) => !value)}>
            <Icon name="UploadCloud" className="h-4 w-4" />
            {sendOpen ? "Close" : "Send to game"}
          </button>
        )}
      </div>

      {entry.gameLink && linked && mode === "draft" && (
        <p className="game-link-note">Save this entry first, then use Send to game.</p>
      )}

      {waitingForItem > 0 && (
        <button className="game-link-waiting" onClick={game.openPage}>
          <Icon name="Clock3" className="h-4 w-4" />
          {waitingForItem === 1 ? "1 change for this item is on its way" : `${waitingForItem} changes for this item are on their way`}
        </button>
      )}

      {picking && catalogue && (
        <div className="game-link-picker">
          <label className="game-link-search">
            <Icon name="Search" className="h-4 w-4" />
            <input
              autoFocus
              value={query}
              placeholder="Search the game's items by name..."
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="game-link-results entry-scroll">
            {results.length ? results.slice(0, 80).map((item) => (
              <button key={`${item.kind}:${item.id}`} className="game-link-result" onClick={() => link(item)}>
                <GameItemIcon entry={item} size="sm" />
                <span>
                  <strong>{item.label}</strong>
                  {typeof item.fields.category === "string" && item.fields.category && <small>{item.fields.category}</small>}
                </span>
              </button>
            )) : (
              <p className="game-link-note">
                {catalogue.entries.length ? "No game item has a name like that." : "The game's published list is empty."}
              </p>
            )}
          </div>
        </div>
      )}

      {sendOpen && linked && catalogue && mode === "saved" && (
        <SendToGamePanel entry={entry} linked={linked} onClose={() => setSendOpen(false)} />
      )}
    </section>
  );
}

function SendToGamePanel({ entry, linked, onClose }: { entry: LoreEntry; linked: CatalogueEntry; onClose: () => void }) {
  const game = useGameChanges();
  const targets = game.catalogue?.targets || [];
  const diff = useMemo(() => compareEntryWithGame(entry, linked, targets), [entry, linked, targets]);
  const iconAvailable = !diff.icon.blocked && Boolean(diff.icon.proposedUrl);
  const iconHandled = isValueRemembered(game.memory, entry.id, "icon", partValue(entry, "icon"));
  const [parts, setParts] = useState<GameChangeParts>(() => ({
    icon: iconAvailable && !iconHandled,
    name: diff.name.differs,
    description: diff.description.differs
  }));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SendEntryResult | null>(null);

  const toggle = (part: GameChangePart) => setParts((current) => ({ ...current, [part]: !current[part] }));
  const anythingTicked = Boolean(parts.icon || parts.name || parts.description);
  const nothingToOffer = !iconAvailable && !diff.name.differs && !diff.description.differs;

  const send = async (iconFile?: File | null) => {
    setBusy(true);
    const next = await game.sendEntryChanges(entry, iconFile ? { icon: true } : parts, { iconFile });
    setResult(next);
    setBusy(false);
    if (next.sent.length) {
      setParts((current) => ({
        icon: current.icon && Boolean(next.iconProblem),
        name: false,
        description: false
      }));
    }
  };

  return (
    <div className="game-send-panel">
      <p className="game-send-intro">
        What differs from the game right now. Tick what to send; the owner accepts or declines it before anything changes in the game.
      </p>

      <label className={`game-send-row ${iconAvailable ? "" : "is-disabled"}`}>
        <input type="checkbox" checked={Boolean(parts.icon)} disabled={!iconAvailable || busy} onChange={() => toggle("icon")} />
        <div>
          <strong>{GAME_CHANGE_PART_LABELS.icon}</strong>
          {iconAvailable ? (
            <div className="game-change-images">
              <figure>
                <span className="game-change-image"><GameItemIcon entry={linked} /></span>
                <figcaption>In the game now</figcaption>
              </figure>
              <Icon name="MoveRight" className="h-5 w-5" />
              <figure>
                <span className="game-change-image">
                  <DriveAwareImage src={diff.icon.proposedUrl} alt="" />
                </span>
                <figcaption>In the Cook Book</figcaption>
              </figure>
            </div>
          ) : (
            <span>{diff.icon.blocked || "This entry has no icon image yet."}</span>
          )}
          {iconAvailable && iconHandled && <span>This icon was already sent or matches the game.</span>}
        </div>
      </label>

      {(["name", "description"] as const).map((part) => {
        const text = diff[part];
        return (
          <label key={part} className={`game-send-row ${text.differs ? "" : "is-disabled"}`}>
            <input type="checkbox" checked={Boolean(parts[part])} disabled={!text.differs || busy} onChange={() => toggle(part)} />
            <div>
              <strong>{text.label}</strong>
              {text.differs ? (
                <div className="game-change-text">
                  <p><small>In the game now</small>{text.current || <em>Empty</em>}</p>
                  <p><small>From this entry's {text.sourceLabel}</small>{text.proposed}</p>
                </div>
              ) : (
                <span>{text.blocked || `Same as the game.`}</span>
              )}
            </div>
          </label>
        );
      })}

      {nothingToOffer && <p className="game-link-note">Nothing here differs from the game.</p>}

      {result && (
        <div className="game-send-result">
          {result.error && <p className="is-problem">{result.error}</p>}
          {result.sent.length > 0 && (
            <p>
              Sent {result.sent.length === 1 ? "1 change" : `${result.sent.length} changes`} for approval.{" "}
              <button className="game-link-inline" onClick={game.openPage}>See game changes</button>
            </p>
          )}
          {result.skipped.map((item) => <p key={`${item.part}:${item.reason}`}>{item.message}</p>)}
          {result.iconProblem && (
            <>
              <p className="is-problem">{result.iconProblem}</p>
              <IconFileFallback
                imageUrl={diff.icon.proposedUrl}
                busy={busy}
                onFile={(file) => void send(file)}
                onRetry={() => void send()}
              />
            </>
          )}
        </div>
      )}

      <div className="game-link-actions">
        <button
          className="button-frame rounded px-3 py-1.5 text-sm"
          disabled={busy || !anythingTicked}
          onClick={() => void send()}
        >
          {busy ? "Sending…" : "Send for approval"}
        </button>
        <button className="tab-frame rounded px-3 py-1.5 text-sm" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
