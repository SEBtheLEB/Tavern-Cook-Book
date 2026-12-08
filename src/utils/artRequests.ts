// Art requests and Workshop's library: the Cook Book side of the "art-requests" and "assets"
// features of the change-source contract (see docs/game-changes.md, "Art requests").
//
// STL Workshop makes an art request (a brief and the clips to draw) and sends its link to an
// artist. On the request's page the artist drops sprite sheets onto the clips, checks how each
// one plays, uploads them and sends them to Workshop, where the owner accepts them like any other
// game change. Pictures sent on their own go to Workshop's library, where the owner imports them
// by hand.
//
// This module has no DOM, React or Vite dependency so it can be tested with node:test.

import {
  BLOB_UPLOAD_MAX_BYTES,
  bytesToBase64,
  readChangePerson,
  readChangeRequest,
  readPngSize,
  readSheetGrid,
  sha256Hex,
  type ChangePerson,
  type ChangeRequest,
  type GameChangesClient,
  type SheetGrid
} from "./gameChanges";

export const MAX_SHEET_BYTES = 32 * 1024 * 1024;
export const ART_REQUEST_QUERY = "artRequest";

export interface StoredPicture {
  sha256: string;
  width: number;
  height: number;
  bytes: number;
}

export interface StoredSheet extends StoredPicture {
  parts?: string[];
}

export interface ArtDelivery {
  file: StoredSheet;
  sheet: SheetGrid;
  preview: StoredPicture | null;
  note: string;
  uploadedBy: ChangePerson;
  uploadedAt: string;
  drive: { id: string; url: string } | null;
  changeRequestId: string | null;
  sentAt: string | null;
}

export type WantedGrid = { [K in keyof SheetGrid]: SheetGrid[K] | null };

export interface ArtSlot {
  id: string;
  set: string;
  setLabel: string;
  clip: string;
  label: string;
  note: string;
  path: string;
  baseSha256: string | null;
  exists: boolean;
  kind: string;
  want: WantedGrid;
  reference: StoredPicture | null;
  sheetReference: StoredPicture | null;
  delivery: ArtDelivery | null;
}

export interface ArtRequest {
  id: string;
  project: string;
  revision: number;
  state: "open" | "closed";
  title: string;
  brief: string;
  dueDate: string | null;
  target: string;
  slots: ArtSlot[];
  createdBy: ChangePerson;
  createdAt: string;
  updatedAt: string;
  link: string;
}

export interface LibraryAsset {
  id: string;
  title: string;
  note: string;
  subject: { kind: string; id: string; name: string } | null;
  file: StoredSheet;
  sheet: SheetGrid | null;
  preview: StoredPicture | null;
  request: { id: string; title: string } | null;
  suggest: { set: string; clip: string } | null;
  uploadedBy: ChangePerson;
  uploadedAt: string;
}

// ---------------------------------------------------------------------------------------------
// Reading answers
// ---------------------------------------------------------------------------------------------

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const asText = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const asNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const isHex64 = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/i.test(value);

function readPicture(value: unknown): StoredPicture | null {
  const source = asRecord(value);
  if (!source || !isHex64(source.sha256)) return null;
  return { sha256: source.sha256.toLowerCase(), width: asNumber(source.width), height: asNumber(source.height), bytes: asNumber(source.bytes) };
}

function readSheet(value: unknown): StoredSheet | null {
  const picture = readPicture(value);
  if (!picture) return null;
  const parts = asRecord(value)?.parts;
  return Array.isArray(parts) ? { ...picture, parts: parts.filter(isHex64) } : picture;
}

function readWanted(value: unknown): WantedGrid {
  const source = asRecord(value) || {};
  const number = (key: string) => (typeof source[key] === "number" && Number.isFinite(source[key] as number) ? source[key] as number : null);
  return {
    frameWidth: number("frameWidth"),
    frameHeight: number("frameHeight"),
    columns: number("columns"),
    rows: number("rows"),
    frameCount: number("frameCount"),
    fps: number("fps"),
    loop: typeof source.loop === "boolean" ? source.loop : null
  };
}

function readDelivery(value: unknown): ArtDelivery | null {
  const source = asRecord(value);
  if (!source) return null;
  const file = readSheet(source.file);
  const sheet = readSheetGrid(source.sheet);
  if (!file || !sheet) return null;
  const drive = asRecord(source.drive);
  return {
    file,
    sheet,
    preview: readPicture(source.preview),
    note: asText(source.note),
    uploadedBy: readChangePerson(source.uploadedBy),
    uploadedAt: asText(source.uploadedAt),
    drive: drive && asText(drive.id) ? { id: asText(drive.id), url: asText(drive.url) } : null,
    changeRequestId: asText(source.changeRequestId) || null,
    sentAt: asText(source.sentAt) || null
  };
}

export function readArtRequest(value: unknown): ArtRequest | null {
  const source = asRecord(value);
  if (!source || !asText(source.id)) return null;
  const slots = (Array.isArray(source.slots) ? source.slots : []).flatMap((item): ArtSlot[] => {
    const slot = asRecord(item);
    if (!slot || !asText(slot.id) || !asText(slot.set) || !asText(slot.clip)) return [];
    return [{
      id: asText(slot.id),
      set: asText(slot.set),
      setLabel: asText(slot.setLabel, asText(slot.set)),
      clip: asText(slot.clip),
      label: asText(slot.label, `${asText(slot.set)} / ${asText(slot.clip)}`),
      note: asText(slot.note),
      path: asText(slot.path),
      baseSha256: isHex64(slot.baseSha256) ? slot.baseSha256.toLowerCase() : null,
      exists: slot.exists === true,
      kind: asText(slot.kind, "new"),
      want: readWanted(slot.want),
      reference: readPicture(slot.reference),
      sheetReference: readPicture(slot.sheetReference),
      delivery: readDelivery(slot.delivery)
    }];
  });
  return {
    id: asText(source.id),
    project: asText(source.project),
    revision: asNumber(source.revision),
    state: source.state === "closed" ? "closed" : "open",
    title: asText(source.title, "Art request"),
    brief: asText(source.brief),
    dueDate: asText(source.dueDate) || null,
    target: asText(source.target),
    slots,
    createdBy: readChangePerson(source.createdBy),
    createdAt: asText(source.createdAt),
    updatedAt: asText(source.updatedAt),
    link: asText(source.link)
  };
}

export function readLibraryAsset(value: unknown): LibraryAsset | null {
  const source = asRecord(value);
  const file = readSheet(source?.file);
  if (!source || !asText(source.id) || !file) return null;
  const subject = asRecord(source.subject);
  const request = asRecord(source.request);
  const suggest = asRecord(source.suggest);
  return {
    id: asText(source.id),
    title: asText(source.title, "Untitled picture"),
    note: asText(source.note),
    subject: subject && asText(subject.id) ? { kind: asText(subject.kind), id: asText(subject.id), name: asText(subject.name) } : null,
    file,
    sheet: readSheetGrid(source.sheet),
    preview: readPicture(source.preview),
    request: request && asText(request.id) ? { id: asText(request.id), title: asText(request.title) } : null,
    suggest: suggest && asText(suggest.set) ? { set: asText(suggest.set), clip: asText(suggest.clip) } : null,
    uploadedBy: readChangePerson(source.uploadedBy),
    uploadedAt: asText(source.uploadedAt)
  };
}

const requireRequest = (value: unknown) => {
  const request = readArtRequest(value);
  if (!request) throw new Error("The Cook Book server sent an art request this page could not read.");
  return request;
};

// ---------------------------------------------------------------------------------------------
// The calls
// ---------------------------------------------------------------------------------------------

export interface ArtClient {
  get(id: string): Promise<{ request: ArtRequest; catalogueTargets: string[] }>;
  list(): Promise<ArtRequest[]>;
  deliver(input: { id: string; slot: string; file: StoredSheet; sheet: SheetGrid; preview?: StoredPicture | null; note?: string; drive?: { id: string; url: string } | null }): Promise<ArtRequest>;
  undeliver(id: string, slot: string): Promise<ArtRequest>;
  submit(id: string, slots?: string[]): Promise<{ request: ArtRequest; changeRequests: ChangeRequest[] }>;
  close(id: string, ifRevision: number): Promise<ArtRequest>;
  assets(): Promise<LibraryAsset[]>;
  putAsset(asset: {
    title: string;
    note?: string;
    subject?: { kind: string; id: string; name: string } | null;
    file: StoredSheet;
    sheet?: SheetGrid | null;
    preview?: StoredPicture | null;
    suggest?: { set: string; clip: string } | null;
    drive?: { id: string; url: string } | null;
  }): Promise<LibraryAsset>;
  removeAsset(id: string): Promise<void>;
}

export function createArtClient(client: GameChangesClient): ArtClient {
  return {
    async get(id) {
      const payload = await client.call("GET", { action: "artrequest.get", id });
      return {
        request: requireRequest(payload.request),
        catalogueTargets: Array.isArray(payload.catalogueTargets) ? payload.catalogueTargets.filter((item): item is string => typeof item === "string") : []
      };
    },
    async list() {
      const payload = await client.call("GET", { action: "artrequest.list" });
      return (Array.isArray(payload.requests) ? payload.requests : []).map(readArtRequest).filter((item): item is ArtRequest => Boolean(item));
    },
    async deliver(input) {
      const payload = await client.call("POST", {
        action: "artrequest.deliver",
        id: input.id,
        slot: input.slot,
        file: { sha256: input.file.sha256, bytes: input.file.bytes, ...(input.file.parts ? { parts: input.file.parts } : {}) },
        sheet: input.sheet,
        preview: input.preview ? { sha256: input.preview.sha256 } : undefined,
        note: input.note || undefined,
        drive: input.drive || undefined
      });
      return requireRequest(payload.request);
    },
    async undeliver(id, slot) {
      return requireRequest((await client.call("POST", { action: "artrequest.undeliver", id, slot })).request);
    },
    async submit(id, slots) {
      const payload = await client.call("POST", { action: "artrequest.submit", id, ...(slots ? { slots } : {}) });
      return {
        request: requireRequest(payload.request),
        changeRequests: (Array.isArray(payload.changeRequests) ? payload.changeRequests : []).map(readChangeRequest).filter((item): item is ChangeRequest => Boolean(item))
      };
    },
    async close(id, ifRevision) {
      return requireRequest((await client.call("POST", { action: "artrequest.close", id, ifRevision })).request);
    },
    async assets() {
      const payload = await client.call("GET", { action: "assets" });
      return (Array.isArray(payload.assets) ? payload.assets : []).map(readLibraryAsset).filter((item): item is LibraryAsset => Boolean(item));
    },
    async putAsset(asset) {
      const payload = await client.call("POST", {
        action: "asset.put",
        asset: {
          ...asset,
          file: { sha256: asset.file.sha256, bytes: asset.file.bytes, ...(asset.file.parts ? { parts: asset.file.parts } : {}) },
          preview: asset.preview ? { sha256: asset.preview.sha256 } : undefined
        }
      });
      const read = readLibraryAsset(payload.asset);
      if (!read) throw new Error("The Cook Book server sent a picture this page could not read.");
      return read;
    },
    async removeAsset(id) {
      await client.call("POST", { action: "asset.remove", id });
    }
  };
}

// ---------------------------------------------------------------------------------------------
// Uploading a sheet
// ---------------------------------------------------------------------------------------------

/**
 * Stores a PNG sheet on the Cook Book: one blob when it fits in 3 MB, otherwise parts of 3 MB
 * sent as plain bytes (a part is not a picture by itself). Blobs already stored are not sent again.
 */
export async function uploadSheet(
  client: Pick<GameChangesClient, "blobHas" | "blobPut">,
  bytes: Uint8Array,
  onProgress: (done: number, total: number) => void = () => {}
): Promise<StoredSheet> {
  const size = readPngSize(bytes);
  if (!size) throw new Error("Sprite sheets must be PNG images.");
  if (bytes.length > MAX_SHEET_BYTES) throw new Error("This sheet is larger than 32 MB. Split it into smaller sheets.");
  const sha256 = await sha256Hex(bytes);
  const pieces: Array<{ data: Uint8Array; sha256: string; mediaType: string }> = [];
  if (bytes.length <= BLOB_UPLOAD_MAX_BYTES) {
    pieces.push({ data: bytes, sha256, mediaType: "image/png" });
  } else {
    for (let start = 0; start < bytes.length; start += BLOB_UPLOAD_MAX_BYTES) {
      const data = bytes.subarray(start, start + BLOB_UPLOAD_MAX_BYTES);
      pieces.push({ data, sha256: await sha256Hex(data), mediaType: "application/octet-stream" });
    }
  }
  const missing = new Set(await client.blobHas(pieces.map((piece) => piece.sha256)));
  let done = 0;
  onProgress(done, pieces.length);
  for (const piece of pieces) {
    if (missing.has(piece.sha256)) {
      await client.blobPut({ sha256: piece.sha256, mediaType: piece.mediaType, base64: bytesToBase64(piece.data) });
    }
    onProgress(++done, pieces.length);
  }
  return {
    sha256,
    bytes: bytes.length,
    width: size.width,
    height: size.height,
    ...(pieces.length > 1 ? { parts: pieces.map((piece) => piece.sha256) } : {})
  };
}

/** Stores a small PNG (a first-frame preview) as one blob. */
export async function uploadPicture(client: Pick<GameChangesClient, "blobHas" | "blobPut">, bytes: Uint8Array): Promise<StoredPicture> {
  const size = readPngSize(bytes);
  if (!size) throw new Error("The preview is not a PNG image.");
  const sha256 = await sha256Hex(bytes);
  if ((await client.blobHas([sha256])).includes(sha256)) {
    await client.blobPut({ sha256, mediaType: "image/png", base64: bytesToBase64(bytes) });
  }
  return { sha256, width: size.width, height: size.height, bytes: bytes.length };
}

// ---------------------------------------------------------------------------------------------
// Grids and matching files to clips
// ---------------------------------------------------------------------------------------------

/** "" when the grid is usable for a picture of this size, otherwise what is wrong (the server checks the same). */
export function sheetGridProblem(grid: SheetGrid, image: { width: number; height: number } | null = null): string {
  const whole = (value: number, low: number, high: number) => Number.isInteger(value) && value >= low && value <= high;
  if (!whole(grid.frameWidth, 1, 8192) || !whole(grid.frameHeight, 1, 8192)) return "The frame size must be whole pixels.";
  if (!whole(grid.columns, 1, 512) || !whole(grid.rows, 1, 512)) return "Columns and rows must be whole numbers from 1 to 512.";
  if (!whole(grid.frameCount, 1, grid.columns * grid.rows)) return `The frame count must be from 1 to ${grid.columns * grid.rows}.`;
  if (!(grid.fps >= 0.1 && grid.fps <= 120)) return "The speed must be from 0.1 to 120 frames a second.";
  if (image && (grid.frameWidth * grid.columns > image.width || grid.frameHeight * grid.rows > image.height)) {
    return `${grid.columns} × ${grid.rows} frames of ${grid.frameWidth} × ${grid.frameHeight} need ${grid.frameWidth * grid.columns} × ${grid.frameHeight * grid.rows} pixels; the picture is ${image.width} × ${image.height}.`;
  }
  return "";
}

/**
 * A first guess at how a dropped sheet is cut: the clip's own frame size when the picture is made
 * of whole frames of it, else one row of square frames, else the whole picture as one frame.
 */
export function guessSheetGrid(width: number, height: number, want: WantedGrid): SheetGrid {
  const fps = want.fps || 8;
  const loop = want.loop ?? true;
  const fw = want.frameWidth, fh = want.frameHeight;
  if (fw && fh && width % fw === 0 && height % fh === 0) {
    const columns = width / fw, rows = height / fh;
    const frameCount = want.frameCount && want.frameCount <= columns * rows && want.columns === columns && want.rows === rows ? want.frameCount : columns * rows;
    return { frameWidth: fw, frameHeight: fh, columns, rows, frameCount, fps, loop };
  }
  if (width > height && width % height === 0) {
    const columns = width / height;
    return { frameWidth: height, frameHeight: height, columns, rows: 1, frameCount: columns, fps, loop };
  }
  if (height > width && height % width === 0) {
    const rows = height / width;
    return { frameWidth: width, frameHeight: width, columns: 1, rows, frameCount: rows, fps, loop };
  }
  return { frameWidth: width, frameHeight: height, columns: 1, rows: 1, frameCount: 1, fps, loop };
}

const words = (value: string) => value
  .replace(/\.[a-z0-9]+$/i, "")
  .replace(/([a-z])([A-Z])/g, "$1 $2")
  .toLowerCase()
  .split(/[^a-z0-9]+/)
  .filter(Boolean);

/**
 * Which clip each dropped file is for, by its name: "mole_walk.png", "Mole Walk.png" and
 * "critter_mole-mole_walk_v2.png" all find the clip "mole_walk". A file that fits no clip, or
 * fits two equally well, is left for the artist to place. Each clip takes one file at most.
 */
export function matchFilesToSlots(fileNames: string[], slots: Array<Pick<ArtSlot, "id" | "set" | "clip" | "label">>): Map<string, string> {
  const scored: Array<{ file: string; slot: string; score: number }> = [];
  for (const file of fileNames) {
    const fileWords = words(file);
    const joined = fileWords.join("_");
    const scores = slots.map((slot) => {
      const clipWords = words(slot.clip);
      const clipJoined = clipWords.join("_");
      let score = 0;
      if (joined === clipJoined) score = 100;
      else if (joined.endsWith(`_${clipJoined}`) || joined.startsWith(`${clipJoined}_`) || joined.includes(`_${clipJoined}_`)) score = 80;
      else if (clipWords.every((word) => fileWords.includes(word))) score = 60 + clipWords.length;
      else {
        const labelWords = words(slot.label);
        if (labelWords.length && labelWords.every((word) => fileWords.includes(word))) score = 50;
      }
      // The set's name in the file breaks a tie between two sets that share clip names.
      if (score && words(slot.set).some((word) => fileWords.includes(word) && !clipWords.includes(word))) score += 5;
      return { file, slot: slot.id, score };
    }).filter((item) => item.score > 0).sort((left, right) => right.score - left.score);
    if (scores.length && (scores.length === 1 || scores[0].score > scores[1].score)) scored.push(scores[0]);
  }
  const result = new Map<string, string>();
  const taken = new Set<string>();
  for (const item of scored.sort((left, right) => right.score - left.score)) {
    if (taken.has(item.slot)) continue;
    taken.add(item.slot);
    result.set(item.file, item.slot);
  }
  return result;
}

export function artRequestProgress(request: Pick<ArtRequest, "slots">) {
  const delivered = request.slots.filter((slot) => slot.delivery).length;
  const sent = request.slots.filter((slot) => slot.delivery?.changeRequestId).length;
  return { total: request.slots.length, delivered, sent, waiting: delivered - sent };
}

export function artRequestIdFromLocation(search: string) {
  const id = new URLSearchParams(search).get(ART_REQUEST_QUERY) || "";
  return /^ar_[A-Za-z0-9_-]{16,64}$/.test(id) ? id : "";
}

export function artRequestPageUrl(id: string, origin = "") {
  return `${origin}/?${ART_REQUEST_QUERY}=${encodeURIComponent(id)}`;
}
