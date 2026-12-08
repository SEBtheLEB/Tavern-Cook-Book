import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DragEvent } from "react";
import workshopLogo from "../assets/stl-workshop-logo.png";
import {
  artRequestProgress,
  createArtClient,
  guessSheetGrid,
  matchFilesToSlots,
  MAX_SHEET_BYTES,
  sheetGridProblem,
  uploadPicture,
  uploadSheet,
  type ArtRequest,
  type ArtSlot,
  type StoredPicture
} from "../utils/artRequests";
import { resolveArtVaultDriveFolder } from "../utils/artVaultDriveFolders";
import { classifyGameChangesError, gameChangesProblemMessage, personLabel, readPngSize, type SheetGrid } from "../utils/gameChanges";
import { uploadImageToDrive } from "../utils/googlePicker";
import { useGameChanges } from "./GameChangesProvider";
import { Icon } from "./Icon";

// The page an art request's link opens (`/?artRequest=<id>`). STL Workshop made the request: a
// brief and the clips to draw, each with the stand-in it replaces. The artist drops sheets here
// (all at once or clip by clip), checks how each plays, uploads them and sends them to Workshop,
// where the owner accepts them like any other game change. See docs/game-changes.md.

interface Draft {
  file: File;
  bytes: Uint8Array;
  url: string;
  size: { width: number; height: number };
  grid: SheetGrid;
  note: string;
  phase: "ready" | "uploading" | "error";
  message: string;
}

const PREVIEW_MAX = 192;

export function ArtRequestPage({ requestId }: { requestId: string }) {
  const game = useGameChanges();
  const art = useMemo(() => (game.client ? createArtClient(game.client) : null), [game.client]);
  const [request, setRequest] = useState<ArtRequest | null>(null);
  const [targets, setTargets] = useState<string[] | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [unplaced, setUnplaced] = useState<File[]>([]);
  const [saveToDrive, setSaveToDrive] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const draftsRef = useRef(drafts);
  draftsRef.current = drafts;

  const load = useCallback(async () => {
    if (!art) return;
    setLoading(true);
    try {
      const answer = await art.get(requestId);
      setRequest(answer.request);
      setTargets(answer.catalogueTargets);
      setProblem("");
    } catch (error) {
      setProblem(gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : ""));
    } finally {
      setLoading(false);
    }
  }, [art, requestId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Let go of the pictures made for local previews.
  useEffect(() => () => Object.values(draftsRef.current).forEach((draft) => URL.revokeObjectURL(draft.url)), []);

  const slots = request?.slots || [];
  const open = request?.state === "open";
  const progress = request ? artRequestProgress(request) : { total: 0, delivered: 0, sent: 0, waiting: 0 };
  const targetReady = !request || !targets || targets.includes(request.target);

  const placeFile = useCallback(async (slot: ArtSlot, file: File) => {
    if (file.size > MAX_SHEET_BYTES) {
      setNotice(`${file.name} is larger than 32 MB. Split it into smaller sheets.`);
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const size = readPngSize(bytes);
    if (!size) {
      setNotice(`${file.name} is not a PNG. Sprite sheets are sent as PNG files.`);
      return;
    }
    setDrafts((current) => {
      if (current[slot.id]) URL.revokeObjectURL(current[slot.id].url);
      return {
        ...current,
        [slot.id]: { file, bytes, url: URL.createObjectURL(file), size, grid: guessSheetGrid(size.width, size.height, slot.want), note: "", phase: "ready", message: "" }
      };
    });
  }, []);

  const dropFiles = useCallback(async (files: File[]) => {
    const pngs = files.filter((file) => /\.png$/i.test(file.name) || file.type === "image/png");
    if (pngs.length < files.length) setNotice("Only PNG files are taken; the others were left out.");
    const open = slots.filter((slot) => !slot.delivery?.changeRequestId);
    const matches = matchFilesToSlots(pngs.map((file) => file.name), open);
    const left: File[] = [];
    for (const file of pngs) {
      const slotId = matches.get(file.name);
      const slot = open.find((item) => item.id === slotId);
      if (slot) await placeFile(slot, file);
      else left.push(file);
    }
    setUnplaced((current) => [...current, ...left]);
  }, [placeFile, slots]);

  const uploadDraft = useCallback(async (slot: ArtSlot) => {
    const draft = draftsRef.current[slot.id];
    if (!art || !game.client || !draft || !request) return false;
    const gridProblem = sheetGridProblem(draft.grid, draft.size);
    if (gridProblem) {
      setDrafts((current) => ({ ...current, [slot.id]: { ...draft, phase: "error", message: gridProblem } }));
      return false;
    }
    setDrafts((current) => ({ ...current, [slot.id]: { ...draft, phase: "uploading", message: "Uploading…" } }));
    try {
      const file = await uploadSheet(game.client, draft.bytes, (done, total) => {
        if (total > 1) setDrafts((current) => current[slot.id] ? { ...current, [slot.id]: { ...current[slot.id], message: `Uploading part ${Math.min(done + 1, total)} of ${total}…` } } : current);
      });
      const preview = await firstFramePreview(draft.url, draft.grid).then((bytes) => uploadPicture(game.client!, bytes)).catch(() => null as StoredPicture | null);
      let drive: { id: string; url: string } | null = null;
      let driveProblem = "";
      if (saveToDrive) {
        try {
          const folder = await resolveArtVaultDriveFolder({ subjectName: slot.setLabel, categoryName: "Sprite Sheets", folderPath: ["Sprite Sheets", slot.setLabel] });
          const uploaded = await uploadImageToDrive(draft.file, folder.id, { fileName: `${slot.clip}.png` });
          drive = { id: uploaded.id, url: uploaded.webViewLink || "" };
        } catch (error) {
          driveProblem = error instanceof Error ? error.message : "Google Drive did not take the copy.";
        }
      }
      const next = await art.deliver({ id: request.id, slot: slot.id, file, sheet: draft.grid, preview, note: draft.note, drive });
      setRequest(next);
      URL.revokeObjectURL(draft.url);
      setDrafts((current) => {
        const copy = { ...current };
        delete copy[slot.id];
        return copy;
      });
      if (driveProblem) setNotice(`Uploaded ${slot.label}, but the Drive copy was not saved: ${driveProblem}`);
      return true;
    } catch (error) {
      const message = gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : "");
      setDrafts((current) => current[slot.id] ? { ...current, [slot.id]: { ...current[slot.id], phase: "error", message } } : current);
      return false;
    }
  }, [art, game.client, request, saveToDrive]);

  const uploadAll = async () => {
    setBusy("upload");
    for (const slot of slots) if (draftsRef.current[slot.id]) await uploadDraft(slot);
    setBusy("");
  };

  const send = async () => {
    if (!art || !request) return;
    setBusy("send");
    try {
      const answer = await art.submit(request.id);
      setRequest(answer.request);
      const count = answer.changeRequests.reduce((sum, item) => sum + item.changes.length, 0);
      setNotice(`Sent ${count} clip${count === 1 ? "" : "s"} to STL Workshop. The owner checks them there before they go into the game.`);
    } catch (error) {
      setNotice(gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : ""));
    } finally {
      setBusy("");
    }
  };

  const removeDelivery = async (slot: ArtSlot) => {
    if (!art || !request) return;
    setBusy(`remove:${slot.id}`);
    try {
      setRequest(await art.undeliver(request.id, slot.id));
    } catch (error) {
      setNotice(gameChangesProblemMessage(classifyGameChangesError(error), error instanceof Error ? error.message : ""));
    } finally {
      setBusy("");
    }
  };

  const leave = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("artRequest");
    window.location.assign(url.pathname + url.search + url.hash);
  };

  const draftCount = Object.keys(drafts).length;

  return (
    <main className="assignment-handoff-page art-request-page theme-dream">
      <header className="assignment-handoff-brand">
        <div className="assignment-handoff-logo">
          <img src={workshopLogo} alt="STL Productionz" />
        </div>
        <div>
          <span>STL Productionz</span>
          <strong className="font-display">Tales of the Tavern</strong>
        </div>
        <button type="button" onClick={leave} title="Open the full Cook Book">
          <Icon name="LayoutDashboard" className="h-4 w-4" />
          Cook Book
        </button>
      </header>

      {!game.available || problem || (loading && !request) ? (
        <section className="assignment-handoff-state">
          <Icon name={loading && !problem ? "CircleDashed" : "ShieldAlert"} className={`h-8 w-8 ${loading && !problem ? "assignment-handoff-spinner" : ""}`} />
          <strong>{!game.available ? "Sign in to the Cook Book to open this art request." : problem ? "This art request could not be opened." : "Opening the art request…"}</strong>
          {(problem || !game.available) && <span>{problem || game.message}</span>}
          {problem && <button type="button" className="button-frame" onClick={() => void load()}>Try again</button>}
        </section>
      ) : request && (
        <>
          <section className="assignment-handoff-intro">
            <span className="assignment-handoff-kicker">Art request from STL Workshop</span>
            <h1 className="font-display">{request.title}</h1>
            {request.brief && <p className="art-request-brief">{request.brief}</p>}
            <div>
              <span><Icon name="UserRound" className="h-4 w-4" /> Asked by {personLabel(request.createdBy)}</span>
              <span><Icon name="ListChecks" className="h-4 w-4" /> {progress.delivered} of {progress.total} uploaded · {progress.sent} sent</span>
              {request.dueDate && <span><Icon name="CalendarDays" className="h-4 w-4" /> Due {request.dueDate}</span>}
              {!open && <span><Icon name="Archive" className="h-4 w-4" /> Closed</span>}
            </div>
          </section>

          {notice && (
            <p className="art-request-notice" role="status">
              {notice}
              <button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><Icon name="X" className="h-4 w-4" /></button>
            </p>
          )}
          {!targetReady && (
            <p className="art-request-notice">
              You can upload now. Sending to Workshop opens once the owner publishes the game's list from STL Workshop again.
            </p>
          )}

          {open && (
            <section
              className="art-request-drop"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event: DragEvent) => {
                event.preventDefault();
                void dropFiles(Array.from(event.dataTransfer.files));
              }}
            >
              <Icon name="UploadCloud" className="h-8 w-8" />
              <strong>Drop all your sheets here</strong>
              <span>Each file goes to the clip its name matches ("{slots[0]?.clip || "walk"}.png"). You can also drop a file on one clip below.</span>
              <label className="button-frame art-request-pick">
                Choose files…
                <input type="file" accept="image/png" multiple hidden onChange={(event) => {
                  void dropFiles(Array.from(event.target.files || []));
                  event.target.value = "";
                }} />
              </label>
              <label className="art-request-drive">
                <input type="checkbox" checked={saveToDrive} onChange={(event) => setSaveToDrive(event.target.checked)} />
                Also save a copy in Google Drive (Art Vault / Sprite Sheets)
              </label>
            </section>
          )}

          {unplaced.length > 0 && (
            <section className="art-request-unplaced">
              <strong>Which clip are these for?</strong>
              {unplaced.map((file, index) => (
                <label key={`${file.name}:${index}`}>
                  <span>{file.name}</span>
                  <select defaultValue="" onChange={(event) => {
                    const slot = slots.find((item) => item.id === event.target.value);
                    if (!slot) return;
                    void placeFile(slot, file);
                    setUnplaced((current) => current.filter((item) => item !== file));
                  }}>
                    <option value="" disabled>Choose a clip</option>
                    {slots.filter((slot) => !slot.delivery?.changeRequestId).map((slot) => <option key={slot.id} value={slot.id}>{slot.label}</option>)}
                  </select>
                  <button type="button" onClick={() => setUnplaced((current) => current.filter((item) => item !== file))}>Leave out</button>
                </label>
              ))}
            </section>
          )}

          <section className="art-request-slots" aria-label="Clips to draw">
            {slots.map((slot) => (
              <SlotCard
                key={slot.id}
                slot={slot}
                draft={drafts[slot.id] || null}
                open={open}
                busy={busy}
                onFile={(file) => void placeFile(slot, file)}
                onDraft={(change) => setDrafts((current) => current[slot.id] ? { ...current, [slot.id]: { ...current[slot.id], ...change, phase: "ready", message: "" } } : current)}
                onDiscard={() => setDrafts((current) => {
                  const copy = { ...current };
                  if (copy[slot.id]) URL.revokeObjectURL(copy[slot.id].url);
                  delete copy[slot.id];
                  return copy;
                })}
                onUpload={() => void uploadDraft(slot)}
                onRemove={() => void removeDelivery(slot)}
              />
            ))}
          </section>

          {open && (
            <footer className="art-request-bar">
              <span>
                {draftCount ? `${draftCount} sheet${draftCount === 1 ? "" : "s"} ready to upload · ` : ""}
                {progress.waiting ? `${progress.waiting} uploaded, not sent yet` : progress.delivered ? "Everything uploaded has been sent" : "Nothing uploaded yet"}
              </span>
              <button type="button" className="tab-frame rounded px-4 py-2 text-sm" disabled={!draftCount || Boolean(busy)} onClick={() => void uploadAll()}>
                {busy === "upload" ? "Uploading…" : `Upload ${draftCount || ""}`.trim()}
              </button>
              <button type="button" className="button-frame rounded px-4 py-2 text-sm" disabled={!progress.waiting || Boolean(busy) || !targetReady} onClick={() => void send()}>
                {busy === "send" ? "Sending…" : "Send to Workshop"}
              </button>
            </footer>
          )}
        </>
      )}
    </main>
  );
}

/** The card already shows the character above the title, so the title drops it when Workshop's label starts with it. */
function clipTitle(slot: ArtSlot) {
  const prefix = `${slot.setLabel} · `;
  return slot.label.startsWith(prefix) && slot.label.length > prefix.length ? slot.label.slice(prefix.length) : slot.label;
}

function SlotCard({
  slot,
  draft,
  open,
  busy,
  onFile,
  onDraft,
  onDiscard,
  onUpload,
  onRemove
}: {
  slot: ArtSlot;
  draft: Draft | null;
  open: boolean;
  busy: string;
  onFile: (file: File) => void;
  onDraft: (change: Partial<Draft>) => void;
  onDiscard: () => void;
  onUpload: () => void;
  onRemove: () => void;
}) {
  const { blobUrl } = useGameChanges();
  const delivery = slot.delivery;
  const sent = Boolean(delivery?.changeRequestId);
  const want = slot.want;
  const wantLine = want.frameWidth && want.frameHeight
    ? `Now: ${want.frameCount || "?"} frames of ${want.frameWidth} × ${want.frameHeight} at ${want.fps || "?"} fps${want.loop === false ? ", plays once" : ""}`
    : slot.kind === "rig" ? "Now played by a 3D rig; this sheet replaces it." : `New clip${want.fps ? ` · about ${want.fps} fps` : ""}${want.loop === false ? ", plays once" : ""}`;
  const gridProblem = draft ? sheetGridProblem(draft.grid, draft.size) : "";
  const setGrid = (key: keyof SheetGrid, value: number | boolean) => draft && onDraft({ grid: { ...draft.grid, [key]: value } });

  return (
    <article
      className={`art-request-slot ${sent ? "is-sent" : delivery ? "is-delivered" : draft ? "is-draft" : ""}`}
      onDragOver={(event) => open && !sent && event.preventDefault()}
      onDrop={(event) => {
        if (!open || sent) return;
        event.preventDefault();
        event.stopPropagation();
        const file = event.dataTransfer.files[0];
        if (file) onFile(file);
      }}
    >
      <header>
        <div>
          <small>{slot.setLabel}</small>
          <h3 className="font-display">{clipTitle(slot)}</h3>
        </div>
        <span className={`game-change-pill ${sent ? "is-applied" : delivery ? "is-accepted" : "is-pending"}`}>
          {sent ? "Sent to Workshop" : delivery ? "Uploaded" : draft ? "Ready to upload" : "Waiting for art"}
        </span>
      </header>
      {slot.note && <p className="art-request-slot-note">{slot.note}</p>}
      <p className="art-request-slot-want">{wantLine}</p>

      <div className="art-request-slot-pictures">
        {slot.reference && (
          <figure>
            <img src={blobUrl(slot.reference.sha256)} alt="" loading="lazy" />
            <figcaption>Stand-in now</figcaption>
          </figure>
        )}
        {slot.sheetReference && (
          <figure>
            <img src={blobUrl(slot.sheetReference.sha256)} alt="" loading="lazy" />
            <figcaption>Current sheet</figcaption>
          </figure>
        )}
        {delivery && !draft && (
          <figure>
            {delivery.preview ? <img src={blobUrl(delivery.preview.sha256)} alt="" loading="lazy" /> : <span><Icon name="Image" className="h-6 w-6" /></span>}
            <figcaption>
              Uploaded by {personLabel(delivery.uploadedBy)} · {delivery.sheet.frameCount} frames of {delivery.sheet.frameWidth} × {delivery.sheet.frameHeight}
              {delivery.drive?.url && <> · <a href={delivery.drive.url} target="_blank" rel="noreferrer">Drive copy</a></>}
            </figcaption>
          </figure>
        )}
      </div>

      {draft ? (
        <div className="art-request-draft">
          <SheetPlayer url={draft.url} grid={draft.grid} />
          <div className="art-request-grid">
            <span className="art-request-file">{draft.file.name} · {draft.size.width} × {draft.size.height}</span>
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
                <input
                  className="field rounded px-2 py-1"
                  type="number"
                  min={key === "fps" ? 0.1 : 1}
                  step={key === "fps" ? 0.5 : 1}
                  value={draft.grid[key] as number}
                  onChange={(event) => setGrid(key, Number(event.target.value))}
                />
              </label>
            ))}
            <label className="art-request-check">
              <input type="checkbox" checked={draft.grid.loop} onChange={(event) => setGrid("loop", event.target.checked)} />
              <span>Loops</span>
            </label>
            <label className="art-request-wide">
              <span>Note for the owner (optional)</span>
              <input className="field rounded px-2 py-1" value={draft.note} maxLength={500} onChange={(event) => onDraft({ note: event.target.value })} />
            </label>
            {(gridProblem || draft.message) && <p className={draft.phase === "error" || gridProblem ? "art-request-error" : "art-request-progress"}>{gridProblem || draft.message}</p>}
            <div className="art-request-actions">
              <button type="button" className="button-frame rounded px-3 py-1.5 text-sm" disabled={Boolean(gridProblem) || draft.phase === "uploading" || Boolean(busy)} onClick={onUpload}>
                {draft.phase === "uploading" ? "Uploading…" : "Upload"}
              </button>
              <button type="button" className="tab-frame rounded px-3 py-1.5 text-sm" disabled={draft.phase === "uploading"} onClick={onDiscard}>Discard</button>
            </div>
          </div>
        </div>
      ) : open && !sent ? (
        <div className="art-request-actions">
          <label className="tab-frame rounded px-3 py-1.5 text-sm art-request-pick">
            {delivery ? "Replace…" : "Choose sheet…"}
            <input type="file" accept="image/png" hidden onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onFile(file);
              event.target.value = "";
            }} />
          </label>
          {delivery && (
            <button type="button" className="tab-frame rounded px-3 py-1.5 text-sm" disabled={Boolean(busy)} onClick={onRemove}>
              {busy === `remove:${slot.id}` ? "Removing…" : "Remove upload"}
            </button>
          )}
        </div>
      ) : null}
    </article>
  );
}

/** Plays a sheet from its grid, the way the game will. */
export function SheetPlayer({ url, grid }: { url: string; grid: SheetGrid }) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const image = new Image();
    let frame = 0;
    let timer = 0;
    let stopped = false;
    const scale = Math.max(1, Math.floor(160 / Math.max(grid.frameWidth, grid.frameHeight)));
    element.width = Math.min(grid.frameWidth * scale, 320);
    element.height = Math.min(grid.frameHeight * scale, 320);
    const draw = () => {
      if (stopped) return;
      const context = element.getContext("2d");
      if (!context) return;
      context.imageSmoothingEnabled = false;
      context.clearRect(0, 0, element.width, element.height);
      const column = frame % grid.columns;
      const row = Math.floor(frame / grid.columns);
      context.drawImage(image, column * grid.frameWidth, row * grid.frameHeight, grid.frameWidth, grid.frameHeight, 0, 0, element.width, element.height);
      // A clip that plays once rests on its last frame for a moment before the preview starts again.
      const last = frame >= grid.frameCount - 1;
      frame = last ? 0 : frame + 1;
      timer = window.setTimeout(draw, (last && !grid.loop ? 800 : 0) + 1000 / Math.max(0.1, grid.fps));
    };
    image.onload = draw;
    image.src = url;
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [url, grid.frameWidth, grid.frameHeight, grid.columns, grid.rows, grid.frameCount, grid.fps, grid.loop]);
  return <canvas ref={canvas} className="art-request-player" aria-label="How the sheet plays" />;
}

/** The first frame, at most 192 pixels across, as PNG bytes: the picture Workshop and the library show. */
export async function firstFramePreview(url: string, grid: SheetGrid): Promise<Uint8Array> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("The sheet could not be read."));
    element.src = url;
  });
  const ratio = Math.min(1, PREVIEW_MAX / Math.max(grid.frameWidth, grid.frameHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(grid.frameWidth * ratio));
  canvas.height = Math.max(1, Math.round(grid.frameHeight * ratio));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas.");
  context.imageSmoothingEnabled = ratio < 1;
  context.drawImage(image, 0, 0, grid.frameWidth, grid.frameHeight, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("The preview could not be made.");
  return new Uint8Array(await blob.arrayBuffer());
}
