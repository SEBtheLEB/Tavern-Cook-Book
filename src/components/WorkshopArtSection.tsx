import { useCallback, useEffect, useMemo, useState } from "react";
import {
  artRequestPageUrl,
  artRequestProgress,
  createArtClient,
  guessSheetGrid,
  MAX_SHEET_BYTES,
  sheetGridProblem,
  uploadPicture,
  uploadSheet,
  type ArtRequest
} from "../utils/artRequests";
import { classifyGameChangesError, gameChangesProblemMessage, personLabel, readPngSize, type SheetGrid } from "../utils/gameChanges";
import { firstFramePreview, SheetPlayer } from "./ArtRequestPage";
import { useGameChanges } from "./GameChangesProvider";
import { Icon } from "./Icon";

// On the Game Changes page: the art requests STL Workshop has made (with the link to each upload
// page), and a way to send one sprite sheet to Workshop's library without a request.

export function WorkshopArtSection() {
  const game = useGameChanges();
  const art = useMemo(() => (game.client ? createArtClient(game.client) : null), [game.client]);
  const [requests, setRequests] = useState<ArtRequest[] | null>(null);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!art) return;
    try {
      setRequests(await art.list());
      setMessage("");
    } catch (error) {
      setMessage(gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : ""));
    }
  }, [art]);

  useEffect(() => {
    void load();
  }, [load, game.loadedAt]);

  if (!art) return null;
  const open = (requests || []).filter((request) => request.state === "open");
  const closed = (requests || []).filter((request) => request.state === "closed");

  return (
    <>
      <section className="game-changes-section">
        <header>
          <h3 className="font-display">Art requests from STL Workshop</h3>
          <span>{open.length}</span>
        </header>
        {message && <p className="game-changes-empty">{message}</p>}
        {!message && requests && !requests.length && (
          <p className="game-changes-empty">No art requests yet. The owner makes them in STL Workshop (Tools &gt; Project Inbox &gt; Art requests).</p>
        )}
        {[...open, ...closed.slice(0, 5)].length > 0 && (
          <div className="game-art-requests">
            {[...open, ...closed.slice(0, 5)].map((request) => {
              const progress = artRequestProgress(request);
              return (
                <article key={request.id} className="game-art-request">
                  <div>
                    <strong className="font-display">{request.title}</strong>
                    <p>
                      {progress.total} clip{progress.total === 1 ? "" : "s"} · {progress.delivered} uploaded · {progress.sent} sent
                      {request.dueDate ? ` · due ${request.dueDate}` : ""} · asked by {personLabel(request.createdBy)}
                      {request.state === "closed" ? " · closed" : ""}
                    </p>
                  </div>
                  <a className="button-frame rounded px-3 py-1.5 text-sm" href={request.link || artRequestPageUrl(request.id)}>
                    {request.state === "open" ? "Open upload page" : "View"}
                  </a>
                </article>
              );
            })}
          </div>
        )}
      </section>
      <LibrarySend />
    </>
  );
}

interface Draft {
  file: File;
  bytes: Uint8Array;
  url: string;
  size: { width: number; height: number };
  grid: SheetGrid;
}

/** Sends one sheet to Workshop's library. The owner imports it in Workshop and chooses the clip there. */
function LibrarySend() {
  const game = useGameChanges();
  const art = useMemo(() => (game.client ? createArtClient(game.client) : null), [game.client]);
  const sets = game.catalogue?.animationSets || [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [title, setTitle] = useState("");
  const [setId, setSetId] = useState("");
  const [clip, setClip] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => () => {
    if (draft) URL.revokeObjectURL(draft.url);
  }, [draft]);

  if (!art || !game.client) return null;
  const set = sets.find((item) => item.id === setId) || null;
  const gridProblem = draft ? sheetGridProblem(draft.grid, draft.size) : "";

  const choose = async (file: File) => {
    setMessage("");
    if (file.size > MAX_SHEET_BYTES) return setMessage("This sheet is larger than 32 MB.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const size = readPngSize(bytes);
    if (!size) return setMessage("Sprite sheets are sent as PNG files.");
    setDraft({ file, bytes, url: URL.createObjectURL(file), size, grid: guessSheetGrid(size.width, size.height, { frameWidth: null, frameHeight: null, columns: null, rows: null, frameCount: null, fps: 8, loop: true }) });
    if (!title) setTitle(file.name.replace(/\.png$/i, "").replace(/[_-]+/g, " "));
  };

  const send = async () => {
    if (!draft || gridProblem || !title.trim()) return;
    setBusy(true);
    try {
      const file = await uploadSheet(game.client!, draft.bytes);
      const preview = await firstFramePreview(draft.url, draft.grid).then((bytes) => uploadPicture(game.client!, bytes)).catch(() => null);
      await art.putAsset({
        title: title.trim(),
        note: note.trim(),
        subject: set ? { kind: "animation-set", id: set.id, name: set.label } : null,
        file,
        sheet: draft.grid,
        preview,
        suggest: set ? { set: set.id, clip: clip.trim() } : null
      });
      setMessage(`Sent "${title.trim()}" to Workshop's library. The owner imports it in STL Workshop (Project Inbox > Library).`);
      setDraft(null);
      setTitle("");
      setNote("");
      setClip("");
    } catch (error) {
      setMessage(gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : ""));
    } finally {
      setBusy(false);
    }
  };

  const setGrid = (key: keyof SheetGrid, value: number | boolean) => draft && setDraft({ ...draft, grid: { ...draft.grid, [key]: value } });

  return (
    <section className="game-changes-section">
      <header>
        <h3 className="font-display">Send a sprite sheet to Workshop</h3>
      </header>
      <p className="game-changes-empty">
        For a sheet nobody asked for yet. It goes to the library in STL Workshop's Project Inbox, where the owner picks the clip it plays in.
      </p>
      <div className="art-request-slot">
        {draft ? (
          <div className="art-request-draft">
            <SheetPlayer url={draft.url} grid={draft.grid} />
            <div className="art-request-grid">
              <span className="art-request-file">{draft.file.name} · {draft.size.width} × {draft.size.height}</span>
              <label className="art-request-wide">
                <span>Title</span>
                <input className="field rounded px-2 py-1" value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
              </label>
              <label>
                <span>Character (optional)</span>
                <select className="field rounded px-2 py-1" value={setId} onChange={(event) => setSetId(event.target.value)}>
                  <option value="">Not sure</option>
                  {sets.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
              <label>
                <span>Clip (optional)</span>
                <input className="field rounded px-2 py-1" list="workshop-art-clips" value={clip} disabled={!set} onChange={(event) => setClip(event.target.value)} />
                <datalist id="workshop-art-clips">
                  {(set?.clips || []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </datalist>
              </label>
              {([
                ["frameWidth", "Frame width"],
                ["frameHeight", "Frame height"],
                ["columns", "Columns"],
                ["rows", "Rows"],
                ["frameCount", "Frames"],
                ["fps", "Frames a second"]
              ] as Array<[keyof SheetGrid, string]>).map(([key, label]) => (
                <label key={key}>
                  <span>{label}</span>
                  <input className="field rounded px-2 py-1" type="number" min={key === "fps" ? 0.1 : 1} step={key === "fps" ? 0.5 : 1} value={draft.grid[key] as number} onChange={(event) => setGrid(key, Number(event.target.value))} />
                </label>
              ))}
              <label className="art-request-check">
                <input type="checkbox" checked={draft.grid.loop} onChange={(event) => setGrid("loop", event.target.checked)} />
                <span>Loops</span>
              </label>
              <label className="art-request-wide">
                <span>Note (optional)</span>
                <input className="field rounded px-2 py-1" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
              </label>
              {gridProblem && <p className="art-request-error">{gridProblem}</p>}
              <div className="art-request-actions">
                <button type="button" className="button-frame rounded px-3 py-1.5 text-sm" disabled={busy || Boolean(gridProblem) || !title.trim()} onClick={() => void send()}>
                  {busy ? "Sending…" : "Send to Workshop"}
                </button>
                <button type="button" className="tab-frame rounded px-3 py-1.5 text-sm" disabled={busy} onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </div>
          </div>
        ) : (
          <div className="art-request-actions">
            <label className="tab-frame rounded px-3 py-1.5 text-sm art-request-pick">
              <Icon name="Upload" className="mr-1 inline h-4 w-4" />
              Choose a sprite sheet…
              <input type="file" accept="image/png" hidden onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void choose(file);
                event.target.value = "";
              }} />
            </label>
          </div>
        )}
        {message && <p className="art-request-progress">{message}</p>}
      </div>
    </section>
  );
}
