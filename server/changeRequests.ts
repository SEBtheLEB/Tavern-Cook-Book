import { createHash, randomBytes } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import { roleCanEdit, roleIsAdmin, type TeamAuthorizer, type TeamRole } from "./teamAccess.js";

/**
 * The source side of the change source contract (`stl.change-source/1`).
 *
 * This backend holds change requests against a Workshop project: a teammate proposes a new
 * icon or new text for a game item, an admin accepts or declines it, and STL Workshop writes
 * accepted changes into the project. The project is only ever written by Workshop; this file
 * only keeps the requests, their states, the proposed files and the catalogue Workshop
 * publishes. Everything here is pure logic over a `ChangeStore`.
 */

export const CHANGE_SOURCE_FORMAT = "stl.change-source/1";
export const CHANGE_REQUEST_FORMAT = "stl.change-request/1";
export const CHANGE_CATALOGUE_FORMAT = "stl.change-catalogue/1";
export const CHANGE_SOURCE_ID = "tavern-cook-book";
export const CHANGE_SOURCE_NAME = "The Tavern Cook Book";
export const DEFAULT_CHANGE_PROJECTS = ["tales-of-the-tavern"];
export const NOT_SET_UP_ERROR = "Game changes are not set up yet.";
export const NO_CATALOGUE_ERROR = "The game's item list hasn't been published from STL Workshop yet.";

export const MAX_BLOB_BYTES = 3 * 1024 * 1024;
export const MAX_CHANGES_PER_REQUEST = 8;
export const MAX_TITLE_LENGTH = 160;
export const MAX_SUMMARY_LENGTH = 2000;
export const MAX_FIELD_VALUE_LENGTH = 4000;
/** Fields one `json-fields` change may set (and name in `base`). */
export const MAX_FIELDS_PER_CHANGE = 16;
/** The `changes` of one proposal, as JSON. Text changes are small; files travel as blobs. */
export const MAX_CHANGES_BYTES = 64 * 1024;
export const MAX_PATH_LENGTH = 400;
export const MAX_CATALOGUE_BYTES = 3 * 1024 * 1024;
export const DEFAULT_LIST_LIMIT = 200;
export const MAX_LIST_LIMIT = 500;

export const ART_REQUEST_FORMAT = "stl.art-request/1";
export const WORKSHOP_ASSET_FORMAT = "stl.workshop-asset/1";
/** The optional parts of the contract this source offers (`info().features`). */
export const CHANGE_SOURCE_FEATURES = ["assets", "art-requests"];
/** A sprite sheet may be up to 32 MB, sent in parts of at most one blob each (the same limits as Workshop). */
export const MAX_SHEET_BYTES = 32 * 1024 * 1024;
export const MAX_SHEET_PARTS = Math.ceil(MAX_SHEET_BYTES / MAX_BLOB_BYTES);
export const MAX_ART_SLOTS = 200;
export const MAX_PREVIEW_BYTES = 512 * 1024;
export const MAX_ART_REQUESTS_LISTED = 500;
export const MAX_ASSETS_LISTED = 2000;

/** File types a proposed file may have. Nothing a browser would run when the file is opened. */
export const ALLOWED_BLOB_MEDIA_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/json",
  "text/plain",
  "application/octet-stream"
];

export const CHANGE_STATES = ["pending", "accepted", "applied", "declined", "conflicted", "superseded", "withdrawn"] as const;
export type ChangeState = typeof CHANGE_STATES[number];
export const FINAL_CHANGE_STATES: ChangeState[] = ["applied", "declined", "superseded", "withdrawn"];

export type FieldValue = string | number | boolean;

export interface ChangePerson {
  email: string;
  name: string;
}

export interface ChangeActor extends ChangePerson {
  accountId: string;
}

export interface FileChange {
  kind: "file";
  target: string;
  path: string;
  sha256: string;
  bytes: number;
  mediaType: string;
  /** What the author's change was made against. `null` means the file is new. */
  baseSha256: string | null;
}

export interface JsonFieldsChange {
  kind: "json-fields";
  target: string;
  path: string;
  set: Record<string, FieldValue>;
  base: Record<string, FieldValue | null>;
}

/** How a sprite sheet is cut and played: the grid Workshop writes into the clip. */
export interface SheetGrid {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  frameCount: number;
  fps: number;
  loop: boolean;
}

/** A sheet and the clip it plays in: animation set `set`, clip `clip` (new or existing). */
export interface SheetSpec extends SheetGrid {
  set: string;
  clip: string;
  name?: string;
}

/**
 * A sprite sheet for a clip of a character's animation set. Workshop writes the picture to
 * `path` and sets the clip in the character document the target names. A sheet larger than
 * one blob (3 MB) is sent in `parts`, each a blob of its own, joined in order by Workshop and
 * checked against `sha256`.
 */
export interface SpriteSheetChange {
  kind: "sprite-sheet";
  target: string;
  path: string;
  sha256: string;
  bytes: number;
  mediaType: "image/png";
  baseSha256: string | null;
  parts?: string[];
  sheet: SheetSpec;
}

export type ProposedChange = FileChange | JsonFieldsChange | SpriteSheetChange;

export interface ChangeDecision {
  decision: "accept" | "decline";
  by: ChangeActor;
  at: string;
  note: string;
  via: "workshop" | "source";
  force: boolean;
}

export interface ChangeApplied {
  at: string;
  by: ChangePerson;
  result: "applied" | "conflicted";
  detail: string;
  backup: string;
}

export interface ChangeHistoryEntry {
  at: string;
  by: ChangePerson;
  event: "proposed" | "superseded" | "accepted" | "declined" | "withdrawn" | "applied" | "conflicted";
  note: string;
}

export interface ChangeRequest {
  format: typeof CHANGE_REQUEST_FORMAT;
  id: string;
  project: string;
  revision: number;
  state: ChangeState;
  title: string;
  summary: string;
  origin: { kind: string; id: string; label: string; field: string } | null;
  subject: { kind: string; id: string } | null;
  changes: ProposedChange[];
  author: ChangeActor;
  createdAt: string;
  updatedAt: string;
  decision: ChangeDecision | null;
  applied: ChangeApplied | null;
  history: ChangeHistoryEntry[];
}

export interface ChangeTarget {
  id: string;
  kind: "file" | "json-fields" | "sprite-sheet";
  match: string;
  mediaType?: string;
  maxBytes?: number;
  image?: { maxWidth?: number; maxHeight?: number };
  fields?: string[];
  /** sprite-sheet: the character document the clips are set in, and the animation sets (ids or globs) it may change. */
  document?: string;
  sets?: string[];
  [extra: string]: unknown;
}

/** A file the store holds: one blob, or a sprite sheet in parts. */
export interface StoredFile {
  sha256: string;
  bytes: number;
  mediaType: string;
  width: number;
  height: number;
  parts?: string[];
}

/** A small picture (a stand-in's first frame, a preview) kept as one blob. */
export interface PictureRef {
  sha256: string;
  width: number;
  height: number;
  bytes?: number;
}

export interface DriveLink {
  id: string;
  url: string;
}

/** What an artist uploaded for one slot of an art request. */
export interface ArtDelivery {
  file: StoredFile;
  sheet: SheetGrid;
  preview: PictureRef | null;
  note: string;
  uploadedBy: ChangePerson;
  uploadedAt: string;
  drive: DriveLink | null;
  /** The change request it was sent to Workshop in, once sent. */
  changeRequestId: string | null;
  sentAt: string | null;
}

/** One clip an art request asks for. Workshop fills everything but `delivery`. */
export interface ArtSlot {
  id: string;
  set: string;
  setLabel: string;
  clip: string;
  label: string;
  note: string;
  /** Where Workshop will write the picture, and what is there now (the change's baseline). */
  path: string;
  baseSha256: string | null;
  exists: boolean;
  kind: "sheet" | "rig" | "empty" | "new";
  /** The grid the clip plays now (null fields: up to the artist). */
  want: { [K in keyof SheetGrid]: SheetGrid[K] | null };
  reference: PictureRef | null;
  sheetReference: PictureRef | null;
  delivery: ArtDelivery | null;
}

/**
 * An art request (`stl.art-request/1`): a brief and the clips to draw, made in STL Workshop.
 * Its link opens a page where an artist uploads a sheet per clip and sends them to Workshop
 * as sprite-sheet change requests.
 */
export interface ArtRequest {
  format: typeof ART_REQUEST_FORMAT;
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
  closedBy: ChangePerson | null;
  closedAt: string | null;
}

/** A picture a teammate sent to Workshop's library without an art request (`stl.workshop-asset/1`). */
export interface WorkshopAsset {
  format: typeof WORKSHOP_ASSET_FORMAT;
  id: string;
  project: string;
  revision: number;
  kind: "sprite-sheet";
  title: string;
  note: string;
  subject: { kind: string; id: string; name: string } | null;
  file: StoredFile;
  sheet: SheetGrid | null;
  preview: PictureRef | null;
  suggest: { set: string; clip: string } | null;
  drive: DriveLink | null;
  uploadedBy: ChangePerson;
  uploadedAt: string;
  updatedAt: string;
  removed: boolean;
}

/** The kinds of document a store keeps besides change requests, each one JSON document per id. */
export type ChangeDocumentCollection = "art-requests" | "assets";

/** What every stored document carries, so a write can be made conditional on the revision read. */
export interface RevisedDocument {
  id: string;
  revision: number;
  updatedAt: string;
}

export interface ChangeCatalogue {
  format: typeof CHANGE_CATALOGUE_FORMAT;
  project: string;
  publishedAt: string;
  publishedBy: ChangePerson;
  targets: ChangeTarget[];
  entries: Array<Record<string, unknown>>;
}

/** An STL account linked to a Cook Book team member (STL Launcher sign-on, `/api/session`). */
export interface AccountLink {
  accountId: string;
  email: string;
  name: string;
  linkedAt: string;
}

export interface StoredBlob {
  mediaType: string;
  data: Buffer;
}

export interface ChangeStore {
  getRequest(project: string, id: string): Promise<ChangeRequest | null>;
  /** Newest first. */
  listRequests(project: string, options: { states?: ChangeState[]; limit: number }): Promise<ChangeRequest[]>;
  insertRequest(request: ChangeRequest): Promise<void>;
  /** Writes `request` only if the stored revision is still `expectedRevision`. False = someone else got there first. */
  updateRequest(request: ChangeRequest, expectedRevision: number): Promise<boolean>;
  /** The subset of `sha256s` that is stored. */
  hasBlobs(project: string, sha256s: string[]): Promise<string[]>;
  putBlob(project: string, blob: { sha256: string; mediaType: string; data: Buffer; createdBy: string }): Promise<{ existed: boolean }>;
  getBlob(project: string, sha256: string): Promise<StoredBlob | null>;
  getCatalogue(project: string): Promise<ChangeCatalogue | null>;
  putCatalogue(project: string, catalogue: ChangeCatalogue): Promise<void>;
  getAccountLink(accountId: string): Promise<AccountLink | null>;
  putAccountLink(link: AccountLink): Promise<void>;
  /** True when a link was removed, false when there was none. */
  deleteAccountLink(accountId: string): Promise<boolean>;
  /** The documents of a collection, most recently changed first. */
  listDocuments<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, limit: number): Promise<T[]>;
  getDocument<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, id: string): Promise<T | null>;
  /**
   * Writes `document` only if the stored copy still has `expectedRevision`; with `null`, only if
   * there is no stored copy yet. False = someone else got there first.
   */
  putDocument(project: string, collection: ChangeDocumentCollection, document: RevisedDocument, expectedRevision: number | null): Promise<boolean>;
}

/** Thrown by a store whose tables or folder do not exist yet. The API answers 503. */
export class ChangeStoreUnavailableError extends Error {
  constructor(message = NOT_SET_UP_ERROR) {
    super(message);
    this.name = "ChangeStoreUnavailableError";
  }
}

export class ChangeRequestError extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.name = "ChangeRequestError";
    this.status = status;
    this.extra = extra;
  }
}

export interface ChangesHttpRequest {
  method: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body?: unknown;
}

export interface ChangesHttpResult {
  status: number;
  /** JSON answer. Absent when `raw` is set. */
  body?: unknown;
  /** Raw bytes answer (`action=blob`). */
  raw?: Buffer;
  headers?: Record<string, string>;
}

export interface ChangesDeps {
  /** `null` when no store is configured: every call that needs one answers 503. */
  store: ChangeStore | null;
  authorize: TeamAuthorizer;
  projects?: string[];
  now?: () => Date;
  newId?: () => string;
  /** Ids for art requests and library pictures (tests). */
  newDocumentId?: (prefix: "ar" | "as") => string;
  /** Where the Cook Book's pages are, for an art request's link. Default: the request's own host. */
  publicOrigin?: string;
}

interface Caller extends ChangeActor {
  role: TeamRole;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const REQUEST_ID_PATTERN = /^cr_[A-Za-z0-9_-]{20,64}$/;
const ART_REQUEST_ID_PATTERN = /^ar_[A-Za-z0-9_-]{16,64}$/;
const ASSET_ID_PATTERN = /^as_[A-Za-z0-9_-]{16,64}$/;
const SLOT_ID_PATTERN = /^s[0-9]{1,4}$/;
// An animation set or clip id, as Workshop's sprite sheets read them (project-system/sprite-sheets.cjs).
const CLIP_ID_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const ACCOUNT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
// What a catalogue target may list (Workshop publishes these).
const FIELD_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_.-]{0,99}$/;
// What a proposal may set: a plain identifier, so a field name can never be a path into the document.
const PROPOSED_FIELD_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const FORBIDDEN_FIELD_NAMES = new Set(["__proto__", "prototype", "constructor"]);
const FORBIDDEN_PATH_SEGMENTS = new Set([".stl", ".git", "node_modules", "builds"]);
// A proposed path is plain ASCII: no `~` (8.3 short names, home folders) and no look-alike dots or slashes.
const PROPOSED_SEGMENT_PATTERN = /^[A-Za-z0-9 _.()+-]+$/;
// Names Windows gives to devices, with or without an extension ("NUL", "con.png", "LPT1.item.json").
const WINDOWS_DEVICE_NAME_PATTERN = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const PROJECT_MANIFEST_NAME = "stl.project.json";
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// ---------------------------------------------------------------------------------------
// HTTP-shaped entry point
// ---------------------------------------------------------------------------------------

export async function handleChangesRequest(request: ChangesHttpRequest, deps: ChangesDeps): Promise<ChangesHttpResult> {
  try {
    if (request.method !== "GET" && request.method !== "POST") {
      throw new ChangeRequestError(405, "Method not allowed.");
    }

    const access = await deps.authorize(request.headers, "member");
    if (!access.ok) throw new ChangeRequestError(access.status, access.error);
    const caller: Caller = { email: access.email, name: access.name, accountId: access.accountId, role: access.role };
    const projects = deps.projects && deps.projects.length ? deps.projects : DEFAULT_CHANGE_PROJECTS;
    const now = deps.now || (() => new Date());

    if (request.method === "GET") {
      const url = new URL(request.url || "/api/changes", "http://localhost");
      const action = url.searchParams.get("action") || "";
      if (action === "info") {
        return ok({
          format: CHANGE_SOURCE_FORMAT,
          source: { id: CHANGE_SOURCE_ID, name: CHANGE_SOURCE_NAME },
          user: { email: caller.email, name: caller.name, role: caller.role, accountId: caller.accountId },
          projects,
          features: CHANGE_SOURCE_FEATURES
        });
      }
      if (!["list", "get", "blob", "catalogue", "assets", "artrequest.list", "artrequest.get"].includes(action)) {
        throw new ChangeRequestError(400, "Unknown game changes action.");
      }
      const project = knownProject(url.searchParams.get("project"), projects);
      const store = requireStore(deps.store);

      if (action === "list") {
        const states = parseStates(url.searchParams.get("state"));
        const limit = parseLimit(url.searchParams.get("limit"));
        const requests = await store.listRequests(project, { states, limit });
        return ok({ requests: sortNewestFirst(requests).slice(0, limit) });
      }
      if (action === "get") {
        const found = await store.getRequest(project, requestId(url.searchParams.get("id")));
        if (!found) throw new ChangeRequestError(404, "That change request does not exist.");
        return ok({ request: found });
      }
      if (action === "blob") {
        const sha256 = sha256Value(url.searchParams.get("sha256"), "sha256");
        const etag = `"${sha256}"`;
        const headers = blobHeaders(etag);
        // The caller is a signed-in member by now (checked above). "Not modified" is only ever
        // said about a file that is stored: a 304 for an unknown hash would vouch for nothing.
        if (ifNoneMatch(request.headers) === etag) {
          if (!(await store.hasBlobs(project, [sha256])).includes(sha256)) {
            throw new ChangeRequestError(404, "That file is not stored here.");
          }
          return { status: 304, raw: Buffer.alloc(0), headers };
        }
        const blob = await store.getBlob(project, sha256);
        if (!blob) throw new ChangeRequestError(404, "That file is not stored here.");
        return { status: 200, raw: blob.data, headers: { ...headers, "Content-Type": servedMediaType(blob.mediaType) } };
      }
      if (action === "assets") return ok({ assets: await listAssets(store, project) });
      if (action === "artrequest.list") {
        const origin = publicOrigin(request.headers, deps.publicOrigin);
        const requests = await store.listDocuments<ArtRequest>(project, "art-requests", MAX_ART_REQUESTS_LISTED);
        return ok({ requests: sortArtRequests(requests).map((item) => withLink(item, origin)) });
      }
      if (action === "artrequest.get") {
        const found = await store.getDocument<ArtRequest>(project, "art-requests", artRequestId(url.searchParams.get("id")));
        if (!found) throw new ChangeRequestError(404, "That art request does not exist.");
        return ok({ request: withLink(found, publicOrigin(request.headers, deps.publicOrigin)), catalogueTargets: await catalogueTargetIds(store, project) });
      }
      return ok({ catalogue: await store.getCatalogue(project) });
    }

    const body = record(request.body);
    if (!body) throw new ChangeRequestError(400, "Send a JSON object.");
    const action = typeof body.action === "string" ? body.action : "";
    if (![...CHANGE_ACTIONS, ...ART_ACTIONS].includes(action)) {
      throw new ChangeRequestError(400, "Unknown game changes action.");
    }
    const project = knownProject(body.project, projects);

    if (ART_ACTIONS.includes(action)) {
      const context: ArtContext = {
        store: requireStore(deps.store),
        project,
        caller,
        at: now(),
        newId: deps.newId || newChangeRequestId,
        newDocumentId: deps.newDocumentId || newDocumentId,
        origin: publicOrigin(request.headers, deps.publicOrigin)
      };
      return ok(await handleArtAction(action, body, context));
    }

    // Role first, so someone who may not do this learns that before anything else.
    if ((action === "blob.put" || action === "propose") && !roleCanEdit(caller.role)) {
      throw new ChangeRequestError(403, "Your Cook Book role is view only, so you cannot propose game changes.");
    }
    if ((action === "decide" || action === "applied" || action === "catalogue.put") && !roleIsAdmin(caller.role)) {
      throw new ChangeRequestError(403, "Only a Cook Book admin can do this.");
    }
    const store = requireStore(deps.store);

    if (action === "blob.put") return ok(await putBlob(store, project, body, caller));
    if (action === "blob.has") {
      const wanted = sha256List(body.sha256);
      const present = new Set(await store.hasBlobs(project, wanted));
      return ok({ missing: wanted.filter((sha256) => !present.has(sha256)) });
    }
    if (action === "propose") {
      return ok(await proposeChange(store, project, body.request, caller, now(), deps.newId || newChangeRequestId));
    }
    if (action === "catalogue.put") {
      const catalogue = buildCatalogue(project, body.catalogue, caller, now());
      await store.putCatalogue(project, catalogue);
      return ok({ publishedAt: catalogue.publishedAt });
    }

    const transition = readTransition(action, body);
    const updated = await transitionRequest(store, project, requestId(body.id), transition, caller, now(), readIfRevision(body.ifRevision));
    return ok({ request: updated });
  } catch (error) {
    if (error instanceof ChangeRequestError) {
      return { status: error.status, body: { ok: false, error: error.message, ...error.extra } };
    }
    if (error instanceof ChangeStoreUnavailableError) {
      return { status: 503, body: { ok: false, error: NOT_SET_UP_ERROR } };
    }
    console.error("[changes] request failed", error instanceof Error ? error.message : error);
    return { status: 500, body: { ok: false, error: "Game changes could not be read or saved. Try again." } };
  }
}

function ok(body: Record<string, unknown>): ChangesHttpResult {
  return { status: 200, body: { ok: true, ...body } };
}

function requireStore(store: ChangeStore | null): ChangeStore {
  if (!store) throw new ChangeStoreUnavailableError();
  return store;
}

function blobHeaders(etag: string): Record<string, string> {
  return {
    ETag: etag,
    // Kept by the caller's own browser only, and checked with this server (sign-in included) before every reuse.
    "Cache-Control": "private, no-cache",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox"
  };
}

function servedMediaType(mediaType: string) {
  return ALLOWED_BLOB_MEDIA_TYPES.includes(mediaType) ? mediaType : "application/octet-stream";
}

function ifNoneMatch(headers: IncomingHttpHeaders) {
  const raw = headers["if-none-match"];
  return String(Array.isArray(raw) ? raw[0] || "" : raw || "").trim();
}

// ---------------------------------------------------------------------------------------
// Blobs
// ---------------------------------------------------------------------------------------

async function putBlob(store: ChangeStore, project: string, body: Record<string, unknown>, caller: Caller) {
  const sha256 = sha256Value(body.sha256, "sha256");
  const mediaType = blobMediaType(body.mediaType);
  const data = decodeBase64(body.base64);
  const actual = sha256Hex(data);
  if (actual !== sha256) {
    throw new ChangeRequestError(400, "The file does not match its SHA-256. Upload it again.");
  }
  if (mediaType === "image/png" && !readPngSize(data)) {
    throw new ChangeRequestError(400, "This file is not a valid PNG image.");
  }
  const { existed } = await store.putBlob(project, { sha256, mediaType, data, createdBy: caller.email });
  return { sha256, bytes: data.length, existed };
}

/** Decodes strict base64. 413 when the decoded file would be over the limit, 400 when it is not base64. */
export function decodeBase64(value: unknown): Buffer {
  if (typeof value !== "string" || !value) throw new ChangeRequestError(400, "The file content is missing.");
  // Refuse on the encoded length first, so an oversized upload is never decoded.
  if (Math.floor((value.length * 3) / 4) - 2 > MAX_BLOB_BYTES) {
    throw new ChangeRequestError(413, "This file is larger than 3 MB.");
  }
  if (value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new ChangeRequestError(400, "The file content is not valid base64.");
  }
  const data = Buffer.from(value, "base64");
  if (data.length > MAX_BLOB_BYTES) throw new ChangeRequestError(413, "This file is larger than 3 MB.");
  if (!data.length) throw new ChangeRequestError(400, "The file is empty.");
  return data;
}

export function sha256Hex(data: Buffer) {
  return createHash("sha256").update(data).digest("hex");
}

/** Width and height from a PNG header, or null when the bytes are not a PNG. */
export function readPngSize(data: Buffer): { width: number; height: number } | null {
  if (data.length < 24 || !data.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (data.toString("latin1", 12, 16) !== "IHDR") return null;
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

function blobMediaType(value: unknown) {
  const mediaType = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!ALLOWED_BLOB_MEDIA_TYPES.includes(mediaType)) {
    throw new ChangeRequestError(400, `Files of type "${mediaType.slice(0, 60) || "unknown"}" are not accepted. Accepted: ${ALLOWED_BLOB_MEDIA_TYPES.join(", ")}.`);
  }
  return mediaType;
}

// ---------------------------------------------------------------------------------------
// Propose
// ---------------------------------------------------------------------------------------

async function proposeChange(
  store: ChangeStore,
  project: string,
  input: unknown,
  caller: Caller,
  at: Date,
  newId: () => string,
  /** Picture sizes of files this backend has already read and checked (art request deliveries). */
  verified: Map<string, { width: number; height: number }> = new Map()
) {
  const draft = record(input);
  if (!draft) throw new ChangeRequestError(400, "The change request is missing.");

  const title = text(draft.title, MAX_TITLE_LENGTH, "The title");
  if (!title) throw new ChangeRequestError(400, "Give the change a title.");
  const summary = text(draft.summary, MAX_SUMMARY_LENGTH, "The summary");
  const changes = validateChanges(draft.changes);
  if (Buffer.byteLength(JSON.stringify(changes), "utf8") > MAX_CHANGES_BYTES) {
    throw new ChangeRequestError(413, "The changes in this request are larger than 64 KB. Send shorter text or fewer changes.");
  }

  // Changes are only taken for what the game project declares, so there is nothing to propose
  // against until Workshop has published its item list.
  const catalogue = await store.getCatalogue(project);
  if (!catalogue) throw new ChangeRequestError(409, NO_CATALOGUE_ERROR);

  // Every proposed file must already be uploaded; its size and type come from the stored copy.
  // A sheet in parts is checked part by part here (all stored, the picture size from the first);
  // Workshop joins the parts and checks the whole file's SHA-256 before it writes anything.
  const sizes = new Map<string, { width: number; height: number } | null>(verified);
  for (const change of changes) {
    if (change.kind === "json-fields" || sizes.has(change.sha256)) continue;
    if (change.kind === "sprite-sheet" && change.parts) {
      const present = new Set(await store.hasBlobs(project, change.parts));
      if (change.parts.some((part) => !present.has(part))) {
        throw new ChangeRequestError(400, `Upload every part of ${change.path} before proposing it.`);
      }
      const first = await store.getBlob(project, change.parts[0]);
      sizes.set(change.sha256, first ? readPngSize(first.data) : null);
      continue;
    }
    const blob = await store.getBlob(project, change.sha256);
    if (!blob) throw new ChangeRequestError(400, `Upload the file for ${change.path} before proposing it.`);
    if (change.bytes !== blob.data.length || change.mediaType !== blob.mediaType) {
      throw new ChangeRequestError(400, `The size or type given for ${change.path} does not match the uploaded file.`);
    }
    sizes.set(change.sha256, readPngSize(blob.data));
  }

  for (const change of changes) {
    const size = change.kind === "json-fields" ? null : sizes.get(change.sha256) || null;
    const problem = targetProblem(change, catalogue.targets, size);
    if (problem) throw new ChangeRequestError(400, problem);
  }

  const stamp = at.toISOString();
  const author: ChangeActor = { email: caller.email, name: caller.name, accountId: caller.accountId };
  const request: ChangeRequest = {
    format: CHANGE_REQUEST_FORMAT,
    id: newId(),
    project,
    revision: 1,
    state: "pending",
    title,
    summary,
    origin: readOrigin(draft.origin),
    subject: readSubject(draft.subject),
    changes,
    author,
    createdAt: stamp,
    updatedAt: stamp,
    decision: null,
    applied: null,
    history: [{ at: stamp, by: person(caller), event: "proposed", note: "" }]
  };
  await store.insertRequest(request);

  // Of the pending requests for the same file or document, only the newest stays pending. This
  // request is already stored, so of two proposals made at the same moment at least one sees the
  // other here, and both apply the same rule: the older one (`isOlderRequest`) is replaced,
  // whichever call notices. Neither can replace the other "both ways".
  const keys = new Set(changeKeys(request));
  const superseded: string[] = [];
  let replacedBy: ChangeRequest | null = null;
  const pending = await store.listRequests(project, { states: ["pending"], limit: 1000 });
  for (const other of pending) {
    if (other.id === request.id || !changeKeys(other).some((key) => keys.has(key))) continue;
    if (isOlderRequest(other, request)) {
      const next = applyTransition(other, { type: "supersede", by: request.id }, author, at);
      // If someone decided the older request in the meantime, their decision stands.
      if (await store.updateRequest(next, other.revision)) superseded.push(other.id);
    } else if (!replacedBy || isOlderRequest(replacedBy, other)) {
      replacedBy = other;
    }
  }

  if (replacedBy) {
    // A newer proposal for the same file or document is already pending: this one gives way to it.
    const next = applyTransition(request, { type: "supersede", by: replacedBy.id }, replacedBy.author, at);
    if (await store.updateRequest(next, request.revision)) return { request: next, superseded };
    // The newer proposal's own call got here first.
    return { request: await store.getRequest(project, request.id) || request, superseded };
  }

  return { request, superseded };
}

/**
 * True when `left` was proposed before `right`: an earlier `createdAt`, and for two made in the
 * same millisecond the lower id. A total order, so two calls always agree on which one is older.
 */
export function isOlderRequest(left: Pick<ChangeRequest, "createdAt" | "id">, right: Pick<ChangeRequest, "createdAt" | "id">): boolean {
  if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt;
  return left.id < right.id;
}

/** `kind:path` for each change, lower-cased because Workshop projects live on case-insensitive disks. */
export function changeKeys(request: Pick<ChangeRequest, "changes">): string[] {
  return request.changes.map((change) => `${change.kind}:${change.path.toLowerCase()}`);
}

export function newChangeRequestId() {
  return `cr_${randomBytes(20).toString("base64url")}`;
}

function validateChanges(value: unknown): ProposedChange[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_CHANGES_PER_REQUEST) {
    throw new ChangeRequestError(400, `A change request carries 1 to ${MAX_CHANGES_PER_REQUEST} changes.`);
  }
  const seen = new Set<string>();
  return value.map((item) => {
    const change = validateChange(item);
    const key = `${change.kind}:${change.path.toLowerCase()}`;
    if (seen.has(key)) throw new ChangeRequestError(400, `${change.path} is changed twice in the same request.`);
    seen.add(key);
    return change;
  });
}

function validateChange(value: unknown): ProposedChange {
  const input = record(value);
  if (!input) throw new ChangeRequestError(400, "A change is not readable.");
  const target = typeof input.target === "string" ? input.target : "";
  if (!ID_PATTERN.test(target)) throw new ChangeRequestError(400, "A change names no valid target.");
  const path = typeof input.path === "string" ? input.path : "";
  const pathProblem = projectPathProblem(path);
  if (pathProblem) throw new ChangeRequestError(400, pathProblem);

  if (input.kind === "file") {
    const bytes = input.bytes;
    if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_BLOB_BYTES) {
      throw new ChangeRequestError(400, `The size given for ${path} is not valid.`);
    }
    const baseSha256 = input.baseSha256 === null || input.baseSha256 === undefined
      ? null
      : sha256Value(input.baseSha256, "baseSha256");
    return {
      kind: "file",
      target,
      path,
      sha256: sha256Value(input.sha256, "sha256"),
      bytes,
      mediaType: blobMediaType(input.mediaType),
      baseSha256
    };
  }

  if (input.kind === "json-fields") {
    const set = fieldValues(input.set, false, `The new values for ${path}`) as Record<string, FieldValue>;
    if (!Object.keys(set).length) throw new ChangeRequestError(400, `No fields are changed in ${path}.`);
    const base = input.base === undefined || input.base === null
      ? {}
      : fieldValues(input.base, true, `The previous values for ${path}`);
    return { kind: "json-fields", target, path, set, base };
  }

  if (input.kind === "sprite-sheet") {
    const bytes = input.bytes;
    if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_SHEET_BYTES) {
      throw new ChangeRequestError(400, `The size given for ${path} is not valid.`);
    }
    const parts = readParts(input.parts, bytes, path);
    if (input.mediaType !== "image/png") throw new ChangeRequestError(400, `${path} must be a PNG image.`);
    const baseSha256 = input.baseSha256 === null || input.baseSha256 === undefined
      ? null
      : sha256Value(input.baseSha256, "baseSha256");
    return {
      kind: "sprite-sheet",
      target,
      path,
      sha256: sha256Value(input.sha256, "sha256"),
      bytes,
      mediaType: "image/png",
      baseSha256,
      ...(parts ? { parts } : {}),
      sheet: readSheetSpec(input.sheet, path)
    };
  }

  throw new ChangeRequestError(400, "A change has an unknown kind.");
}

/** The parts of a large sheet: 2 to MAX_SHEET_PARTS blobs. Required when the sheet is larger than one blob. */
function readParts(value: unknown, bytes: number, label: string): string[] | null {
  if (value === undefined || value === null) {
    if (bytes > MAX_BLOB_BYTES) throw new ChangeRequestError(400, `${label} is larger than 3 MB and must be sent in parts.`);
    return null;
  }
  if (!Array.isArray(value) || value.length < 2 || value.length > MAX_SHEET_PARTS) {
    throw new ChangeRequestError(400, `${label} names its parts wrongly: send 2 to ${MAX_SHEET_PARTS} parts.`);
  }
  const parts = value.map((item) => sha256Value(item, "A part"));
  if (parts.length * MAX_BLOB_BYTES < bytes) throw new ChangeRequestError(400, `The parts of ${label} cannot add up to its size.`);
  return parts;
}

/** A sheet's grid, checked the way Workshop checks it (project-system/sprite-sheets.cjs sheetProblem). */
export function sheetGridProblem(grid: Record<string, unknown>, image: { width: number; height: number } | null = null): string {
  const whole = (value: unknown, low: number, high: number) => typeof value === "number" && Number.isInteger(value) && value >= low && value <= high;
  if (!whole(grid.frameWidth, 1, 8192) || !whole(grid.frameHeight, 1, 8192)) return "the frame size must be whole pixels from 1 to 8192";
  if (!whole(grid.columns, 1, 512) || !whole(grid.rows, 1, 512)) return "columns and rows must be whole numbers from 1 to 512";
  const cells = (grid.columns as number) * (grid.rows as number);
  if (!whole(grid.frameCount, 1, cells)) return `the frame count must be from 1 to ${cells} (columns × rows)`;
  if (typeof grid.fps !== "number" || !Number.isFinite(grid.fps) || grid.fps < 0.1 || grid.fps > 120) return "the speed must be from 0.1 to 120 frames a second";
  if (typeof grid.loop !== "boolean") return "loop must be yes or no";
  if (image) {
    const width = (grid.frameWidth as number) * (grid.columns as number), height = (grid.frameHeight as number) * (grid.rows as number);
    if (width > image.width || height > image.height) {
      return `a grid of ${grid.columns} × ${grid.rows} frames of ${grid.frameWidth} × ${grid.frameHeight} needs ${width} × ${height} pixels, and the picture is ${image.width} × ${image.height}`;
    }
  }
  return "";
}

export function readSheetGrid(value: unknown, label: string): SheetGrid {
  const input = record(value);
  if (!input) throw new ChangeRequestError(400, `${label}: say how the sheet is cut (frame size, columns, rows, frames, speed).`);
  const problem = sheetGridProblem(input);
  if (problem) throw new ChangeRequestError(400, `${label}: ${problem}.`);
  return {
    frameWidth: input.frameWidth as number,
    frameHeight: input.frameHeight as number,
    columns: input.columns as number,
    rows: input.rows as number,
    frameCount: input.frameCount as number,
    fps: input.fps as number,
    loop: input.loop as boolean
  };
}

function readSheetSpec(value: unknown, label: string): SheetSpec {
  const input = record(value);
  const grid = readSheetGrid(input, label);
  const set = typeof input?.set === "string" ? input.set : "";
  const clip = typeof input?.clip === "string" ? input.clip : "";
  if (!CLIP_ID_PATTERN.test(set) || FORBIDDEN_FIELD_NAMES.has(set)) throw new ChangeRequestError(400, `${label}: the animation set id is not valid.`);
  if (!CLIP_ID_PATTERN.test(clip) || FORBIDDEN_FIELD_NAMES.has(clip)) throw new ChangeRequestError(400, `${label}: the clip id is not valid.`);
  const name = text(input?.name, 120, "The clip name");
  return { set, clip, ...(name ? { name } : {}), ...grid };
}

function fieldValues(value: unknown, allowNull: boolean, label: string): Record<string, FieldValue | null> {
  const source = record(value);
  if (!source) throw new ChangeRequestError(400, `${label} are not readable.`);
  const names = Object.keys(source);
  if (names.length > MAX_FIELDS_PER_CHANGE) {
    throw new ChangeRequestError(400, `${label} list more than ${MAX_FIELDS_PER_CHANGE} fields.`);
  }
  const result: Record<string, FieldValue | null> = {};
  for (const name of names) {
    if (!PROPOSED_FIELD_NAME_PATTERN.test(name) || FORBIDDEN_FIELD_NAMES.has(name)) {
      throw new ChangeRequestError(400, `${label} use a field name that is not allowed.`);
    }
    const entry = source[name];
    const valid = (typeof entry === "string" && entry.length <= MAX_FIELD_VALUE_LENGTH)
      || (typeof entry === "number" && Number.isFinite(entry))
      || typeof entry === "boolean"
      || (allowNull && entry === null);
    if (!valid) {
      throw new ChangeRequestError(400, `${label} must be text of at most ${MAX_FIELD_VALUE_LENGTH} characters, numbers or yes/no values.`);
    }
    result[name] = entry as FieldValue | null;
  }
  return result;
}

function readOrigin(value: unknown): ChangeRequest["origin"] {
  const input = record(value);
  if (!input) return null;
  return {
    kind: text(input.kind, 80, "The origin kind"),
    id: text(input.id, 200, "The origin id"),
    label: text(input.label, 200, "The origin label"),
    field: text(input.field, 80, "The origin field")
  };
}

function readSubject(value: unknown): ChangeRequest["subject"] {
  const input = record(value);
  if (!input) return null;
  const kind = text(input.kind, 80, "The subject kind");
  const id = text(input.id, 200, "The subject id");
  return kind && id ? { kind, id } : null;
}

// ---------------------------------------------------------------------------------------
// Paths, globs and targets (the same rules Workshop applies; Workshop checks again)
// ---------------------------------------------------------------------------------------

/**
 * "" when `path` is a well-formed project-relative path, otherwise the reason it is refused.
 * Forward slashes, no `..`, no absolute paths, no drive letters or colons, never inside
 * `.stl`, `.git`, `node_modules` or `Builds`.
 *
 * A proposed path (not a target pattern) is stricter still: every folder and file name is made
 * of `A-Z a-z 0-9`, space and `_ . ( ) + -` only, is not a Windows device name (`NUL`,
 * `con.png`) and is not the project manifest `stl.project.json`.
 */
export function projectPathProblem(path: string, options: { glob?: boolean } = {}): string {
  const what = options.glob ? "A target pattern" : "A file path";
  if (typeof path !== "string" || !path) return `${what} is missing.`;
  if (path.length > MAX_PATH_LENGTH) return `${what} is too long.`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(path)) return `${what} contains characters that are not allowed.`;
  if (path.includes("\\")) return `${what} must use forward slashes.`;
  if (path.startsWith("/") || path.includes(":")) return `${what} must be relative to the project.`;
  if (/[<>"|?]/.test(path) || (!options.glob && path.includes("*"))) return `${what} contains characters that are not allowed.`;
  const segments = path.split("/");
  for (const segment of segments) {
    if (!segment) return `${what} has an empty folder name.`;
    if (segment === "." || segment === "..") return `${what} may not step outside the project.`;
    if (segment !== segment.trim() || segment.endsWith(".")) return `${what} has a folder or file name that is not allowed.`;
    if (FORBIDDEN_PATH_SEGMENTS.has(segment.toLowerCase())) return `${what} points into a folder that game changes may not touch.`;
    if (options.glob) continue;
    if (!PROPOSED_SEGMENT_PATTERN.test(segment)) return `${what} contains characters that are not allowed.`;
    // Windows reads "NUL", "nul.png" and "NUL .txt" as the device, whatever follows the first dot.
    if (WINDOWS_DEVICE_NAME_PATTERN.test(segment.split(".")[0].trimEnd())) return `${what} has a folder or file name that is not allowed.`;
    if (segment.toLowerCase() === PROJECT_MANIFEST_NAME) return `${what} points at the project file, which game changes may not touch.`;
  }
  return "";
}

// `*` matches inside one path segment. `**` matches across segments, and a `**` folder step
// may match no folders at all: "Assets/**" + "/*.png" matches "Assets/a.png" and "Assets/x/y/a.png".
export function globToRegExp(glob: string): RegExp {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === "*") {
      if (glob[index + 1] === "*") {
        index += 1;
        if (glob[index + 1] === "/") {
          index += 1;
          source += "(?:[^/]+/)*";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else {
      source += char.replace(/[.+^${}()|[\]\\?]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`);
}

export function matchesGlob(glob: string, path: string) {
  return globToRegExp(glob).test(path);
}

/**
 * "" when the change fits the target it names, otherwise the reason it is refused: unknown
 * target, wrong kind, path outside the pattern, field not listed, wrong type, too large.
 */
export function targetProblem(
  change: ProposedChange,
  targets: ChangeTarget[],
  pngSize: { width: number; height: number } | null = null
): string {
  const target = targets.find((candidate) => candidate.id === change.target);
  if (!target) return `${change.path}: the game project has no target called "${change.target}".`;
  if (target.kind !== change.kind) return `${change.path}: target "${target.id}" does not take this kind of change.`;
  if (!matchesGlob(target.match, change.path)) return `${change.path} is not a file that target "${target.id}" may change.`;

  if (change.kind === "json-fields") {
    const allowed = new Set(Array.isArray(target.fields) ? target.fields : []);
    const refused = Object.keys(change.set).find((name) => !allowed.has(name));
    return refused ? `${change.path}: the field "${refused}" may not be changed through target "${target.id}".` : "";
  }

  if (change.kind === "sprite-sheet") {
    const sets = Array.isArray(target.sets) && target.sets.length ? target.sets : ["*"];
    if (!sets.some((pattern) => matchesGlob(pattern, change.sheet.set))) {
      return `${change.path}: the animation set "${change.sheet.set}" is not one target "${target.id}" may change.`;
    }
    if (pngSize) {
      const problem = sheetGridProblem(change.sheet as unknown as Record<string, unknown>, pngSize);
      if (problem) return `${change.path}: ${problem}.`;
    }
  }

  if (target.mediaType && target.mediaType !== change.mediaType) {
    return `${change.path} must be ${target.mediaType}.`;
  }
  if (typeof target.maxBytes === "number" && change.bytes > target.maxBytes) {
    return `${change.path} is larger than the ${target.maxBytes} bytes this target allows.`;
  }
  if (target.image) {
    if (change.mediaType !== "image/png" || !pngSize) return `${change.path} must be a valid PNG image.`;
    const { maxWidth, maxHeight } = target.image;
    if ((typeof maxWidth === "number" && pngSize.width > maxWidth) || (typeof maxHeight === "number" && pngSize.height > maxHeight)) {
      return `${change.path} is ${pngSize.width}x${pngSize.height}; this target allows at most ${maxWidth ?? "any"}x${maxHeight ?? "any"}.`;
    }
  }
  return "";
}

// ---------------------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------------------

export type ChangeTransition =
  | { type: "withdraw" }
  | { type: "supersede"; by: string }
  | { type: "decide"; decision: "accept" | "decline"; note: string; force: boolean; via: "workshop" | "source" }
  | { type: "applied"; result: "applied" | "conflicted"; detail: string; backup: string };

/** The state a transition leads to, or null when it is not allowed from `state`. */
export function nextChangeState(state: ChangeState, transition: ChangeTransition): ChangeState | null {
  if (transition.type === "withdraw") return state === "pending" ? "withdrawn" : null;
  if (transition.type === "supersede") return state === "pending" ? "superseded" : null;
  if (transition.type === "decide") {
    if (transition.decision === "accept") return state === "pending" || state === "conflicted" ? "accepted" : null;
    return state === "pending" || state === "accepted" || state === "conflicted" ? "declined" : null;
  }
  if (state !== "accepted") return null;
  return transition.result === "applied" ? "applied" : "conflicted";
}

/** The request after the transition: new state, revision + 1, a history entry. Throws 409 when not allowed. */
export function applyTransition(request: ChangeRequest, transition: ChangeTransition, actor: ChangeActor, at: Date): ChangeRequest {
  const state = nextChangeState(request.state, transition);
  if (!state) {
    throw new ChangeRequestError(409, `This change request is ${request.state}, so that is no longer possible.`, { request });
  }
  const stamp = at.toISOString();
  const by = person(actor);
  const next: ChangeRequest = {
    ...request,
    state,
    revision: request.revision + 1,
    updatedAt: stamp,
    history: [...request.history]
  };

  if (transition.type === "withdraw") {
    next.history.push({ at: stamp, by, event: "withdrawn", note: "" });
  } else if (transition.type === "supersede") {
    next.history.push({ at: stamp, by, event: "superseded", note: `Replaced by ${transition.by}` });
  } else if (transition.type === "decide") {
    next.decision = {
      decision: transition.decision,
      by: { email: actor.email, name: actor.name, accountId: actor.accountId },
      at: stamp,
      note: transition.note,
      via: transition.via,
      // Forcing only means something for a request Workshop reported as conflicted.
      force: transition.decision === "accept" && request.state === "conflicted" && transition.force
    };
    next.history.push({ at: stamp, by, event: transition.decision === "accept" ? "accepted" : "declined", note: transition.note });
  } else {
    next.applied = { at: stamp, by, result: transition.result, detail: transition.detail, backup: transition.backup };
    next.history.push({ at: stamp, by, event: transition.result, note: transition.detail });
  }
  return next;
}

async function transitionRequest(
  store: ChangeStore,
  project: string,
  id: string,
  transition: ChangeTransition,
  caller: Caller,
  at: Date,
  ifRevision: number | null
): Promise<ChangeRequest> {
  const current = await store.getRequest(project, id);
  if (!current) throw new ChangeRequestError(404, "That change request does not exist.");
  if (transition.type === "withdraw" && current.author.email !== caller.email && !roleIsAdmin(caller.role)) {
    throw new ChangeRequestError(403, "Only the person who proposed this change, or an admin, can withdraw it.");
  }
  if (ifRevision !== null && ifRevision !== current.revision) {
    throw new ChangeRequestError(409, "This change request was updated by someone else. Here is the current version.", { request: current });
  }
  const next = applyTransition(current, transition, caller, at);
  if (!await store.updateRequest(next, current.revision)) {
    const latest = await store.getRequest(project, id);
    throw new ChangeRequestError(409, "This change request was updated by someone else. Here is the current version.", { request: latest });
  }
  return next;
}

function readTransition(action: string, body: Record<string, unknown>): ChangeTransition {
  if (action === "withdraw") return { type: "withdraw" };
  if (action === "decide") {
    if (body.decision !== "accept" && body.decision !== "decline") {
      throw new ChangeRequestError(400, "The decision must be accept or decline.");
    }
    const via = body.via === undefined || body.via === null ? "source" : body.via;
    if (via !== "workshop" && via !== "source") throw new ChangeRequestError(400, "The decision must say whether it came from workshop or source.");
    return {
      type: "decide",
      decision: body.decision,
      note: text(body.note, MAX_SUMMARY_LENGTH, "The note"),
      force: body.force === true,
      via
    };
  }
  if (body.result !== "applied" && body.result !== "conflicted") {
    throw new ChangeRequestError(400, "The result must be applied or conflicted.");
  }
  return {
    type: "applied",
    result: body.result,
    detail: text(body.detail, MAX_SUMMARY_LENGTH, "The detail"),
    backup: text(body.backup, 200, "The backup id")
  };
}

function readIfRevision(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ChangeRequestError(400, "ifRevision must be a whole number.");
  }
  return value;
}

// ---------------------------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------------------------

function buildCatalogue(project: string, input: unknown, caller: Caller, at: Date): ChangeCatalogue {
  const source = record(input);
  if (!source) throw new ChangeRequestError(400, "The catalogue is missing.");
  if (source.format !== undefined && source.format !== CHANGE_CATALOGUE_FORMAT) {
    throw new ChangeRequestError(400, "This catalogue format is not supported.");
  }
  if (source.project !== undefined && source.project !== project) {
    throw new ChangeRequestError(400, "The catalogue is for a different project.");
  }
  if (!Array.isArray(source.targets) || source.targets.length > 200) {
    throw new ChangeRequestError(400, "The catalogue needs a list of targets.");
  }
  if (!Array.isArray(source.entries) || source.entries.length > 20000) {
    throw new ChangeRequestError(400, "The catalogue needs a list of entries.");
  }

  const targetIds = new Set<string>();
  const targets = source.targets.map((value) => {
    const target = validateTarget(value);
    if (targetIds.has(target.id)) throw new ChangeRequestError(400, `The catalogue lists target "${target.id}" twice.`);
    targetIds.add(target.id);
    return target;
  });
  const entries = source.entries.map((value) => {
    const entry = record(value);
    if (!entry || typeof entry.kind !== "string" || !entry.kind || typeof entry.id !== "string" || !entry.id) {
      throw new ChangeRequestError(400, "Every catalogue entry needs a kind and an id.");
    }
    return entry;
  });

  let catalogue: ChangeCatalogue;
  try {
    // A JSON round trip keeps the declared targets and entries as published, minus anything that is not data.
    catalogue = JSON.parse(JSON.stringify({
      format: CHANGE_CATALOGUE_FORMAT,
      project,
      publishedAt: at.toISOString(),
      publishedBy: person(caller),
      targets,
      entries
    })) as ChangeCatalogue;
  } catch {
    throw new ChangeRequestError(400, "The catalogue is not readable.");
  }
  if (Buffer.byteLength(JSON.stringify(catalogue), "utf8") > MAX_CATALOGUE_BYTES) {
    throw new ChangeRequestError(413, "The catalogue is larger than 3 MB.");
  }
  return catalogue;
}

function validateTarget(value: unknown): ChangeTarget {
  const target = record(value);
  if (!target) throw new ChangeRequestError(400, "A catalogue target is not readable.");
  if (typeof target.id !== "string" || !ID_PATTERN.test(target.id)) {
    throw new ChangeRequestError(400, "A catalogue target has no valid id.");
  }
  if (target.kind !== "file" && target.kind !== "json-fields" && target.kind !== "sprite-sheet") {
    throw new ChangeRequestError(400, `Target "${target.id}" has an unknown kind.`);
  }
  if (target.kind === "sprite-sheet") {
    const documentPath = typeof target.document === "string" ? target.document : "";
    if (projectPathProblem(documentPath) || !documentPath.toLowerCase().endsWith(".json")) {
      throw new ChangeRequestError(400, `Target "${target.id}" needs the path of its character document.`);
    }
    if (target.sets !== undefined && (!Array.isArray(target.sets) || target.sets.length > 200
      || target.sets.some((pattern) => typeof pattern !== "string" || !/^[A-Za-z0-9_*][A-Za-z0-9_.*-]{0,79}$/.test(pattern)))) {
      throw new ChangeRequestError(400, `Target "${target.id}" has an unreadable list of animation sets.`);
    }
  }
  const matchProblem = projectPathProblem(typeof target.match === "string" ? target.match : "", { glob: true });
  if (matchProblem) throw new ChangeRequestError(400, `Target "${target.id}": ${matchProblem}`);
  if (target.kind === "json-fields") {
    const fields = target.fields;
    if (!Array.isArray(fields) || !fields.length || fields.some((name) => typeof name !== "string" || !FIELD_NAME_PATTERN.test(name) || FORBIDDEN_FIELD_NAMES.has(name))) {
      throw new ChangeRequestError(400, `Target "${target.id}" needs a list of fields.`);
    }
  }
  if (target.mediaType !== undefined && typeof target.mediaType !== "string") {
    throw new ChangeRequestError(400, `Target "${target.id}" has an unreadable media type.`);
  }
  if (target.maxBytes !== undefined && (typeof target.maxBytes !== "number" || !Number.isFinite(target.maxBytes) || target.maxBytes < 1)) {
    throw new ChangeRequestError(400, `Target "${target.id}" has an unreadable size limit.`);
  }
  if (target.image !== undefined && !record(target.image)) {
    throw new ChangeRequestError(400, `Target "${target.id}" has an unreadable image limit.`);
  }
  return target as unknown as ChangeTarget;
}

// ---------------------------------------------------------------------------------------
// Art requests and Workshop's library (the "art-requests" and "assets" features)
//
// Workshop makes an art request: a brief and the clips to draw, each with where its picture
// will be written and the stand-in it replaces. Its link opens a Cook Book page where an artist
// uploads a sheet per clip (`artrequest.deliver`) and sends them to Workshop
// (`artrequest.submit`), which proposes ordinary sprite-sheet change requests: the owner still
// accepts each one in Workshop, and Workshop alone writes the project. Every delivery, and every
// picture sent with `asset.put`, is also listed in the library (`assets`) that Workshop can
// import from by hand.
// ---------------------------------------------------------------------------------------

const CHANGE_ACTIONS = ["blob.put", "blob.has", "propose", "withdraw", "decide", "applied", "catalogue.put"];
const ART_ACTIONS = ["artrequest.put", "artrequest.deliver", "artrequest.undeliver", "artrequest.submit", "artrequest.close", "asset.put", "asset.remove"];
const SLOT_KINDS = ["sheet", "rig", "empty", "new"] as const;
const WRITE_ATTEMPTS = 4;

interface ArtContext {
  store: ChangeStore;
  project: string;
  caller: Caller;
  at: Date;
  newId: () => string;
  newDocumentId: (prefix: "ar" | "as") => string;
  origin: string;
}

export function newDocumentId(prefix: "ar" | "as") {
  return `${prefix}_${randomBytes(18).toString("base64url")}`;
}

function roleCanRequestArt(role: TeamRole) {
  return role === "admin" || role === "editor";
}

async function handleArtAction(action: string, body: Record<string, unknown>, context: ArtContext): Promise<Record<string, unknown>> {
  const { caller } = context;
  if (action === "artrequest.put" && !roleCanRequestArt(caller.role)) {
    throw new ChangeRequestError(403, "Only a Cook Book editor or admin can make art requests.");
  }
  if (!roleCanEdit(caller.role)) {
    throw new ChangeRequestError(403, "Your Cook Book role is view only, so you cannot upload art for the game.");
  }
  if (action === "artrequest.put") return createArtRequest(body.request, context);
  if (action === "asset.put") return { asset: await putAsset(body.asset, context) };
  if (action === "asset.remove") return { asset: await removeAsset(body.id, context) };

  const id = artRequestId(body.id);
  const ifRevision = readIfRevision(body.ifRevision);
  if (action === "artrequest.deliver") {
    const slotId = slotIdValue(body.slot);
    const delivery = await readDelivery(body, context);
    const request = await updateArtRequest(context, id, ifRevision, (current) => {
      if (current.state !== "open") throw new ChangeRequestError(409, "This art request is closed, so it takes no more uploads.", { request: withLink(current, context.origin) });
      const slot = findSlot(current, slotId);
      return { ...current, slots: current.slots.map((item) => (item.id === slot.id ? { ...item, delivery } : item)) };
    });
    return { request };
  }
  if (action === "artrequest.undeliver") {
    const slotId = slotIdValue(body.slot);
    const request = await updateArtRequest(context, id, ifRevision, (current) => {
      const slot = findSlot(current, slotId);
      if (!slot.delivery) return null;
      if (slot.delivery.changeRequestId) throw new ChangeRequestError(409, "This picture was already sent to Workshop. Withdraw its change request instead.");
      if (slot.delivery.uploadedBy.email !== caller.email && !roleCanRequestArt(caller.role)) {
        throw new ChangeRequestError(403, "Only the person who uploaded this picture, or an editor, can remove it.");
      }
      return { ...current, slots: current.slots.map((item) => (item.id === slot.id ? { ...item, delivery: null } : item)) };
    });
    return { request };
  }
  if (action === "artrequest.close") {
    const request = await updateArtRequest(context, id, ifRevision, (current) => {
      if (current.state === "closed") return null;
      if (current.createdBy.email !== caller.email && !roleCanRequestArt(caller.role)) {
        throw new ChangeRequestError(403, "Only the person who made this art request, or an editor, can close it.");
      }
      return { ...current, state: "closed", closedBy: person(caller), closedAt: context.at.toISOString() };
    });
    return { request };
  }
  return submitArtRequest(id, body.slots, context);
}

async function createArtRequest(input: unknown, context: ArtContext) {
  const draft = record(input);
  if (!draft) throw new ChangeRequestError(400, "The art request is missing.");
  const title = text(draft.title, MAX_TITLE_LENGTH, "The title");
  if (!title) throw new ChangeRequestError(400, "Give the art request a title.");
  const brief = text(draft.brief, 4000, "The brief");
  const dueDate = draft.dueDate === undefined || draft.dueDate === null || draft.dueDate === "" ? null : text(draft.dueDate, 10, "The due date");
  if (dueDate !== null && !DATE_PATTERN.test(dueDate)) throw new ChangeRequestError(400, "The due date must be written as YYYY-MM-DD.");
  const target = typeof draft.target === "string" ? draft.target : "";
  if (!ID_PATTERN.test(target)) throw new ChangeRequestError(400, "The art request names no valid sprite-sheet target.");
  if (!Array.isArray(draft.slots) || draft.slots.length < 1 || draft.slots.length > MAX_ART_SLOTS) {
    throw new ChangeRequestError(400, `An art request asks for 1 to ${MAX_ART_SLOTS} clips.`);
  }
  const ids = new Set<string>();
  const clips = new Set<string>();
  const slots = draft.slots.map((value) => {
    const slot = readSlot(value);
    if (ids.has(slot.id)) throw new ChangeRequestError(400, `The art request lists slot ${slot.id} twice.`);
    const key = `${slot.set}/${slot.clip}`;
    if (clips.has(key)) throw new ChangeRequestError(400, `The art request asks for ${key} twice.`);
    ids.add(slot.id);
    clips.add(key);
    return slot;
  });
  // The stand-ins the slots show must be stored here already (Workshop uploads them first).
  const pictures = [...new Set(slots.flatMap((slot) => [slot.reference?.sha256, slot.sheetReference?.sha256]).filter((value): value is string => Boolean(value)))];
  const present = new Set(await context.store.hasBlobs(context.project, pictures));
  const missing = pictures.find((sha256) => !present.has(sha256));
  if (missing) throw new ChangeRequestError(400, "Upload the stand-in pictures before making the art request.");

  const stamp = context.at.toISOString();
  const request: ArtRequest = {
    format: ART_REQUEST_FORMAT,
    id: context.newDocumentId("ar"),
    project: context.project,
    revision: 1,
    state: "open",
    title,
    brief,
    dueDate,
    target,
    slots,
    createdBy: person(context.caller),
    createdAt: stamp,
    updatedAt: stamp,
    closedBy: null,
    closedAt: null
  };
  if (Buffer.byteLength(JSON.stringify(request), "utf8") > MAX_CATALOGUE_BYTES) {
    throw new ChangeRequestError(413, "The art request is larger than 3 MB. Ask for fewer clips or write shorter notes.");
  }
  if (!await context.store.putDocument(context.project, "art-requests", request, null)) {
    throw new ChangeRequestError(409, "An art request with this id already exists. Try again.");
  }
  const linked = withLink(request, context.origin);
  return { request: linked, link: linked.link };
}

function readSlot(value: unknown): ArtSlot {
  const input = record(value);
  if (!input) throw new ChangeRequestError(400, "A clip of the art request is not readable.");
  const id = slotIdValue(input.id);
  const set = typeof input.set === "string" ? input.set : "";
  const clip = typeof input.clip === "string" ? input.clip : "";
  if (!CLIP_ID_PATTERN.test(set) || !CLIP_ID_PATTERN.test(clip)) throw new ChangeRequestError(400, `Slot ${id} names no valid animation set and clip.`);
  const path = typeof input.path === "string" ? input.path : "";
  const pathProblem = projectPathProblem(path);
  if (pathProblem) throw new ChangeRequestError(400, `Slot ${id}: ${pathProblem}`);
  const kind = SLOT_KINDS.includes(input.kind as typeof SLOT_KINDS[number]) ? input.kind as ArtSlot["kind"] : "new";
  const want = record(input.want) || {};
  const number = (key: string, low: number, high: number, whole = true) => {
    const entry = want[key];
    if (entry === null || entry === undefined) return null;
    if (typeof entry !== "number" || !Number.isFinite(entry) || entry < low || entry > high || (whole && !Number.isInteger(entry))) {
      throw new ChangeRequestError(400, `Slot ${id}: the wanted ${key} is not valid.`);
    }
    return entry;
  };
  return {
    id,
    set,
    setLabel: text(input.setLabel, 160, "The set name") || set,
    clip,
    label: text(input.label, 160, "The clip label") || `${set} / ${clip}`,
    note: text(input.note, MAX_SUMMARY_LENGTH, "The note"),
    path,
    baseSha256: input.baseSha256 === null || input.baseSha256 === undefined ? null : sha256Value(input.baseSha256, "baseSha256"),
    exists: input.exists === true,
    kind,
    want: {
      frameWidth: number("frameWidth", 1, 8192),
      frameHeight: number("frameHeight", 1, 8192),
      columns: number("columns", 1, 512),
      rows: number("rows", 1, 512),
      frameCount: number("frameCount", 1, 512 * 512),
      fps: number("fps", 0.1, 120, false),
      loop: typeof want.loop === "boolean" ? want.loop : null
    },
    reference: readPicture(input.reference, `Slot ${id}'s stand-in`),
    sheetReference: readPicture(input.sheetReference, `Slot ${id}'s current sheet`),
    delivery: null
  };
}

function readPicture(value: unknown, label: string): PictureRef | null {
  if (value === undefined || value === null) return null;
  const input = record(value);
  if (!input) throw new ChangeRequestError(400, `${label} is not readable.`);
  const size = (entry: unknown) => typeof entry === "number" && Number.isInteger(entry) && entry > 0 && entry <= 65535;
  if (!size(input.width) || !size(input.height)) throw new ChangeRequestError(400, `${label} has no valid picture size.`);
  const picture: PictureRef = { sha256: sha256Value(input.sha256, label), width: input.width as number, height: input.height as number };
  if (input.bytes !== undefined) {
    if (typeof input.bytes !== "number" || !Number.isInteger(input.bytes) || input.bytes < 1 || input.bytes > MAX_BLOB_BYTES) {
      throw new ChangeRequestError(400, `${label} has no valid size.`);
    }
    picture.bytes = input.bytes;
  }
  return picture;
}

/** A delivery: the uploaded sheet (one blob or parts), how it is cut, an optional first-frame preview. */
async function readDelivery(body: Record<string, unknown>, context: ArtContext): Promise<ArtDelivery> {
  const file = await readStoredSheet(body.file, context);
  const sheet = readSheetGrid(body.sheet, "The sheet");
  const problem = sheetGridProblem(sheet as unknown as Record<string, unknown>, file);
  if (problem) throw new ChangeRequestError(400, `The sheet does not fit the picture: ${problem}.`);
  return {
    file,
    sheet,
    preview: await readPreview(body.preview, context),
    note: text(body.note, MAX_SUMMARY_LENGTH, "The note"),
    uploadedBy: person(context.caller),
    uploadedAt: context.at.toISOString(),
    drive: readDrive(body.drive),
    changeRequestId: null,
    sentAt: null
  };
}

/**
 * A PNG sheet the store holds. A sheet in parts is read part by part, joined and checked against
 * its SHA-256 here, so a wrong part is caught while the artist is still on the page.
 */
async function readStoredSheet(value: unknown, context: ArtContext): Promise<StoredFile> {
  const input = record(value);
  if (!input) throw new ChangeRequestError(400, "Say which uploaded file this is.");
  const sha256 = sha256Value(input.sha256, "The file's sha256");
  const bytes = input.bytes;
  if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_SHEET_BYTES) {
    throw new ChangeRequestError(400, "The sheet's size is not valid (at most 32 MB).");
  }
  const parts = readParts(input.parts, bytes, "The sheet");
  let first: Buffer;
  if (parts) {
    const chunks: Buffer[] = [];
    let total = 0;
    for (const part of parts) {
      const blob = await context.store.getBlob(context.project, part);
      if (!blob) throw new ChangeRequestError(400, "Upload every part of the sheet first.");
      total += blob.data.length;
      if (total > bytes) throw new ChangeRequestError(400, "The parts of the sheet add up to more than its size.");
      chunks.push(blob.data);
    }
    const joined = Buffer.concat(chunks);
    if (joined.length !== bytes || sha256Hex(joined) !== sha256) {
      throw new ChangeRequestError(400, "The parts of the sheet do not join into the file. Upload it again.");
    }
    first = chunks[0];
  } else {
    const blob = await context.store.getBlob(context.project, sha256);
    if (!blob) throw new ChangeRequestError(400, "Upload the sheet first.");
    if (blob.data.length !== bytes) throw new ChangeRequestError(400, "The size given for the sheet does not match the uploaded file.");
    first = blob.data;
  }
  const size = readPngSize(first);
  if (!size) throw new ChangeRequestError(400, "Sprite sheets must be PNG images.");
  return { sha256, bytes, mediaType: "image/png", width: size.width, height: size.height, ...(parts ? { parts } : {}) };
}

async function readPreview(value: unknown, context: ArtContext): Promise<PictureRef | null> {
  if (value === undefined || value === null) return null;
  const input = record(value);
  const sha256 = sha256Value(input?.sha256, "The preview's sha256");
  const blob = await context.store.getBlob(context.project, sha256);
  if (!blob) throw new ChangeRequestError(400, "Upload the preview picture first.");
  const size = readPngSize(blob.data);
  if (!size || blob.data.length > MAX_PREVIEW_BYTES) throw new ChangeRequestError(400, "The preview must be a PNG of at most 512 KB.");
  return { sha256, width: size.width, height: size.height, bytes: blob.data.length };
}

function readDrive(value: unknown): DriveLink | null {
  const input = record(value);
  if (!input) return null;
  const id = typeof input.id === "string" && /^[A-Za-z0-9_-]{10,200}$/.test(input.id) ? input.id : "";
  const url = typeof input.url === "string" && /^https:\/\/(drive|docs)\.google\.com\//.test(input.url) && input.url.length <= 400 ? input.url : "";
  return id ? { id, url } : null;
}

/** Sends the delivered, unsent clips to Workshop as sprite-sheet change requests, one per animation set (8 clips at most each). */
async function submitArtRequest(id: string, wanted: unknown, context: ArtContext) {
  const { store, project } = context;
  const current = await store.getDocument<ArtRequest>(project, "art-requests", id);
  if (!current) throw new ChangeRequestError(404, "That art request does not exist.");
  if (current.state !== "open") throw new ChangeRequestError(409, "This art request is closed.");
  let only: Set<string> | null = null;
  if (wanted !== undefined && wanted !== null) {
    if (!Array.isArray(wanted) || wanted.length > MAX_ART_SLOTS) throw new ChangeRequestError(400, "Send a list of slots.");
    only = new Set(wanted.map(slotIdValue));
  }
  const ready = current.slots.filter((slot) => slot.delivery && !slot.delivery.changeRequestId && (!only || only.has(slot.id)));
  if (!ready.length) throw new ChangeRequestError(400, "Upload a picture for a clip first: there is nothing new to send.");

  const catalogue = await store.getCatalogue(project);
  if (!catalogue) throw new ChangeRequestError(409, NO_CATALOGUE_ERROR);
  const target = catalogue.targets.find((item) => item.id === current.target);
  if (!target || target.kind !== "sprite-sheet") {
    throw new ChangeRequestError(409, "STL Workshop has not published this project's sprite sheets yet. In Workshop, open Tools > Project Inbox and publish the game's list again.");
  }

  const groups = new Map<string, ArtSlot[]>();
  for (const slot of ready) groups.set(slot.set, [...(groups.get(slot.set) || []), slot]);
  const sent = new Map<string, string>();
  const requests: ChangeRequest[] = [];
  for (const slots of groups.values()) {
    for (let start = 0; start < slots.length; start += MAX_CHANGES_PER_REQUEST) {
      const chunk = slots.slice(start, start + MAX_CHANGES_PER_REQUEST);
      const verified = new Map(chunk.map((slot) => [slot.delivery!.file.sha256, { width: slot.delivery!.file.width, height: slot.delivery!.file.height }]));
      const names = chunk.map((slot) => slot.clip).join(", ");
      const { request } = await proposeChange(store, project, {
        title: `${current.title}: ${chunk[0].setLabel} (${names})`.slice(0, MAX_TITLE_LENGTH),
        summary: [current.brief, ...chunk.map((slot) => (slot.delivery!.note ? `${slot.clip}: ${slot.delivery!.note}` : ""))].filter(Boolean).join("\n").slice(0, MAX_SUMMARY_LENGTH),
        origin: { kind: "art-request", id: current.id, label: current.title.slice(0, 200), field: chunk.map((slot) => slot.id).join(",").slice(0, 80) },
        subject: { kind: "animation-set", id: chunk[0].set },
        changes: chunk.map((slot) => {
          const delivery = slot.delivery!;
          return {
            kind: "sprite-sheet",
            target: current.target,
            path: slot.path,
            sha256: delivery.file.sha256,
            bytes: delivery.file.bytes,
            mediaType: "image/png",
            baseSha256: slot.baseSha256,
            ...(delivery.file.parts ? { parts: delivery.file.parts } : {}),
            sheet: { set: slot.set, clip: slot.clip, ...delivery.sheet }
          };
        })
      }, context.caller, context.at, context.newId, verified);
      requests.push(request);
      chunk.forEach((slot) => sent.set(slot.id, request.id));
    }
  }

  const stamp = context.at.toISOString();
  const request = await updateArtRequest(context, id, null, (latest) => ({
    ...latest,
    slots: latest.slots.map((slot) => {
      const changeRequestId = sent.get(slot.id);
      // Only the delivery that was sent: a newer upload made meanwhile stays unsent.
      if (!changeRequestId || !slot.delivery || slot.delivery.file.sha256 !== ready.find((item) => item.id === slot.id)?.delivery?.file.sha256) return slot;
      return { ...slot, delivery: { ...slot.delivery, changeRequestId, sentAt: stamp } };
    })
  }));
  return { request, changeRequests: requests };
}

async function putAsset(input: unknown, context: ArtContext): Promise<WorkshopAsset> {
  const draft = record(input);
  if (!draft) throw new ChangeRequestError(400, "The picture is missing.");
  const title = text(draft.title, MAX_TITLE_LENGTH, "The title");
  if (!title) throw new ChangeRequestError(400, "Give the picture a title.");
  const file = await readStoredSheet(draft.file, context);
  let sheet: SheetGrid | null = null;
  if (draft.sheet !== undefined && draft.sheet !== null) {
    sheet = readSheetGrid(draft.sheet, "The sheet");
    const problem = sheetGridProblem(sheet as unknown as Record<string, unknown>, file);
    if (problem) throw new ChangeRequestError(400, `The sheet does not fit the picture: ${problem}.`);
  }
  const subjectInput = record(draft.subject);
  const subject = subjectInput
    ? { kind: text(subjectInput.kind, 80, "The subject kind"), id: text(subjectInput.id, 200, "The subject id"), name: text(subjectInput.name, 200, "The subject name") }
    : null;
  const suggestInput = record(draft.suggest);
  let suggest: WorkshopAsset["suggest"] = null;
  if (suggestInput) {
    const set = typeof suggestInput.set === "string" ? suggestInput.set : "";
    const clip = typeof suggestInput.clip === "string" ? suggestInput.clip : "";
    if (!CLIP_ID_PATTERN.test(set) || (clip && !CLIP_ID_PATTERN.test(clip))) throw new ChangeRequestError(400, "The suggested animation set or clip id is not valid.");
    suggest = { set, clip };
  }
  const stamp = context.at.toISOString();
  const asset: WorkshopAsset = {
    format: WORKSHOP_ASSET_FORMAT,
    id: context.newDocumentId("as"),
    project: context.project,
    revision: 1,
    kind: "sprite-sheet",
    title,
    note: text(draft.note, MAX_SUMMARY_LENGTH, "The note"),
    subject: subject && subject.kind && subject.id ? subject : null,
    file,
    sheet,
    preview: await readPreview(draft.preview, context),
    suggest,
    drive: readDrive(draft.drive),
    uploadedBy: person(context.caller),
    uploadedAt: stamp,
    updatedAt: stamp,
    removed: false
  };
  if (!await context.store.putDocument(context.project, "assets", asset, null)) {
    throw new ChangeRequestError(409, "A picture with this id already exists. Try again.");
  }
  return asset;
}

async function removeAsset(value: unknown, context: ArtContext): Promise<WorkshopAsset> {
  const id = typeof value === "string" ? value.trim() : "";
  if (!ASSET_ID_PATTERN.test(id)) throw new ChangeRequestError(400, "The picture id is not valid.");
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
    const current = await context.store.getDocument<WorkshopAsset>(context.project, "assets", id);
    if (!current) throw new ChangeRequestError(404, "That picture is not in the library.");
    if (current.removed) return current;
    if (current.uploadedBy.email !== context.caller.email && !roleCanRequestArt(context.caller.role)) {
      throw new ChangeRequestError(403, "Only the person who sent this picture, or an editor, can remove it.");
    }
    const next: WorkshopAsset = { ...current, removed: true, revision: current.revision + 1, updatedAt: context.at.toISOString() };
    if (await context.store.putDocument(context.project, "assets", next, current.revision)) return next;
  }
  throw new ChangeRequestError(409, "The library was busy. Try again.");
}

/**
 * Reads the art request, lets `change` make the next version (null: nothing to change) and writes
 * it only over the revision read, retrying when someone else wrote first. With `ifRevision`, a
 * request someone else changed since the caller read it is refused instead.
 */
async function updateArtRequest(
  context: ArtContext,
  id: string,
  ifRevision: number | null,
  change: (current: ArtRequest) => ArtRequest | null
): Promise<ArtRequest & { link: string }> {
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
    const current = await context.store.getDocument<ArtRequest>(context.project, "art-requests", id);
    if (!current) throw new ChangeRequestError(404, "That art request does not exist.");
    if (ifRevision !== null && ifRevision !== current.revision) {
      throw new ChangeRequestError(409, "This art request was changed by someone else. Here is the current version.", { request: withLink(current, context.origin) });
    }
    const next = change(current);
    if (!next) return withLink(current, context.origin);
    const written: ArtRequest = { ...next, revision: current.revision + 1, updatedAt: context.at.toISOString() };
    if (await context.store.putDocument(context.project, "art-requests", written, current.revision)) return withLink(written, context.origin);
  }
  throw new ChangeRequestError(409, "The art request was busy. Try again.");
}

function findSlot(request: ArtRequest, slotId: string): ArtSlot {
  const slot = request.slots.find((item) => item.id === slotId);
  if (!slot) throw new ChangeRequestError(404, "This art request has no such clip.");
  return slot;
}

/** The library: every delivered clip of every art request, then the pictures sent on their own. Newest first. */
export async function listAssets(store: ChangeStore, project: string) {
  const [requests, assets] = await Promise.all([
    store.listDocuments<ArtRequest>(project, "art-requests", MAX_ART_REQUESTS_LISTED),
    store.listDocuments<WorkshopAsset>(project, "assets", MAX_ASSETS_LISTED)
  ]);
  const out: Array<Record<string, unknown>> = [];
  for (const request of requests) {
    for (const slot of request.slots || []) {
      const delivery = slot.delivery;
      if (!delivery) continue;
      out.push({
        id: `art:${request.id}:${slot.id}`,
        kind: "sprite-sheet",
        title: slot.label,
        note: delivery.note,
        subject: { kind: "animation-set", id: slot.set, name: slot.setLabel },
        file: delivery.file,
        sheet: delivery.sheet,
        preview: delivery.preview,
        request: { id: request.id, title: request.title },
        suggest: { set: slot.set, clip: slot.clip },
        changeRequestId: delivery.changeRequestId,
        drive: delivery.drive,
        uploadedBy: delivery.uploadedBy,
        uploadedAt: delivery.uploadedAt
      });
    }
  }
  for (const asset of assets) {
    if (asset.removed) continue;
    out.push({
      id: asset.id,
      kind: asset.kind,
      title: asset.title,
      note: asset.note,
      subject: asset.subject,
      file: asset.file,
      sheet: asset.sheet,
      preview: asset.preview,
      request: null,
      suggest: asset.suggest,
      drive: asset.drive,
      uploadedBy: asset.uploadedBy,
      uploadedAt: asset.uploadedAt
    });
  }
  return out
    .sort((left, right) => String(right.uploadedAt).localeCompare(String(left.uploadedAt)))
    .slice(0, MAX_ASSETS_LISTED);
}

function sortArtRequests(requests: ArtRequest[]): ArtRequest[] {
  return [...requests].sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
}

function withLink<T extends ArtRequest>(request: T, origin: string): T & { link: string } {
  return { ...request, link: `${origin}/?artRequest=${encodeURIComponent(request.id)}` };
}

/** The ids of the sprite-sheet targets Workshop has published, so the upload page can say whether sending works yet. */
async function catalogueTargetIds(store: ChangeStore, project: string) {
  const catalogue = await store.getCatalogue(project);
  return catalogue ? catalogue.targets.filter((target) => target.kind === "sprite-sheet").map((target) => target.id) : [];
}

/** The origin the Cook Book's pages are served from: `TAVERN_PUBLIC_URL`, else the request's own host. */
export function publicOrigin(headers: IncomingHttpHeaders, configured?: string): string {
  const fixed = String(configured || process.env.TAVERN_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/\s]+$/.test(fixed)) return fixed;
  const first = (value: string | string[] | undefined) => String(Array.isArray(value) ? value[0] : value || "").split(",")[0].trim();
  const host = first(headers["x-forwarded-host"]) || first(headers.host);
  const proto = first(headers["x-forwarded-proto"]) || (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? "http" : "https");
  if (!/^[A-Za-z0-9.-]+(:\d+)?$|^\[::1\](:\d+)?$/.test(host) || (proto !== "http" && proto !== "https")) return "";
  return `${proto}://${host}`;
}

function artRequestId(value: unknown): string {
  const id = typeof value === "string" ? value.trim() : "";
  if (!ART_REQUEST_ID_PATTERN.test(id)) throw new ChangeRequestError(400, "The art request id is not valid.");
  return id;
}

function slotIdValue(value: unknown): string {
  const id = typeof value === "string" ? value.trim() : "";
  if (!SLOT_ID_PATTERN.test(id)) throw new ChangeRequestError(400, "The clip id of the art request is not valid.");
  return id;
}

export function isValidDocumentId(collection: ChangeDocumentCollection, value: string) {
  return (collection === "art-requests" ? ART_REQUEST_ID_PATTERN : ASSET_ID_PATTERN).test(value);
}

// ---------------------------------------------------------------------------------------
// Account links (used by STL Launcher sign-on: server/sessionBackend.ts, docs/desktop-app.md)
// ---------------------------------------------------------------------------------------

export async function saveAccountLink(
  store: ChangeStore,
  input: { accountId: string; email: string; name?: string },
  at: Date = new Date()
): Promise<AccountLink> {
  const accountId = String(input.accountId || "").trim();
  if (!ACCOUNT_ID_PATTERN.test(accountId)) throw new ChangeRequestError(400, "The STL account id is not valid.");
  const email = String(input.email || "").trim().toLowerCase();
  if (!email || !email.includes("@") || email.length > 254) throw new ChangeRequestError(400, "The email address is not valid.");
  const link: AccountLink = {
    accountId,
    email,
    name: String(input.name || "").trim().slice(0, 200),
    linkedAt: at.toISOString()
  };
  await store.putAccountLink(link);
  return link;
}

export async function findAccountLink(store: ChangeStore, accountId: string): Promise<AccountLink | null> {
  const id = String(accountId || "").trim();
  return ACCOUNT_ID_PATTERN.test(id) ? store.getAccountLink(id) : null;
}

/** Removes the link for an STL account. True when there was one. */
export async function removeAccountLink(store: ChangeStore, accountId: string): Promise<boolean> {
  const id = String(accountId || "").trim();
  if (!ACCOUNT_ID_PATTERN.test(id)) throw new ChangeRequestError(400, "The STL account id is not valid.");
  return store.deleteAccountLink(id);
}

export function isValidAccountId(value: string) {
  return ACCOUNT_ID_PATTERN.test(value);
}

export function isValidSha256(value: string) {
  return SHA256_PATTERN.test(value);
}

export function isValidRequestId(value: string) {
  return REQUEST_ID_PATTERN.test(value);
}

export function isValidProjectId(value: string) {
  return ID_PATTERN.test(value);
}

// ---------------------------------------------------------------------------------------
// Small readers
// ---------------------------------------------------------------------------------------

/** The projects this source accepts changes for: `TAVERN_CHANGE_PROJECTS` (comma list) or the default. */
export function configuredChangeProjects(env: NodeJS.ProcessEnv = process.env): string[] {
  const configured = String(env.TAVERN_CHANGE_PROJECTS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => ID_PATTERN.test(value));
  return configured.length ? [...new Set(configured)] : DEFAULT_CHANGE_PROJECTS;
}

function knownProject(value: unknown, projects: string[]): string {
  const project = typeof value === "string" ? value.trim() : "";
  if (!ID_PATTERN.test(project)) throw new ChangeRequestError(400, "Say which project this is for.");
  if (!projects.includes(project)) throw new ChangeRequestError(404, "This Cook Book does not take changes for that project.");
  return project;
}

function requestId(value: unknown): string {
  const id = typeof value === "string" ? value.trim() : "";
  if (!REQUEST_ID_PATTERN.test(id)) throw new ChangeRequestError(400, "The change request id is not valid.");
  return id;
}

function sha256Value(value: unknown, label: string): string {
  const sha256 = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!SHA256_PATTERN.test(sha256)) throw new ChangeRequestError(400, `${label} must be a SHA-256 in hex.`);
  return sha256;
}

function sha256List(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 500) {
    throw new ChangeRequestError(400, "Send a list of up to 500 SHA-256 values.");
  }
  return [...new Set(value.map((item) => sha256Value(item, "sha256")))];
}

function parseStates(value: string | null): ChangeState[] | undefined {
  if (!value) return undefined;
  const states = value.split(",").map((item) => item.trim()).filter(Boolean);
  const unknown = states.find((state) => !(CHANGE_STATES as readonly string[]).includes(state));
  if (unknown) throw new ChangeRequestError(400, `"${unknown.slice(0, 40)}" is not a change request state.`);
  return states.length ? [...new Set(states)] as ChangeState[] : undefined;
}

function parseLimit(value: string | null): number {
  if (!value) return DEFAULT_LIST_LIMIT;
  const limit = Number(value);
  if (!Number.isInteger(limit) || limit < 1) throw new ChangeRequestError(400, "limit must be a whole number.");
  return Math.min(limit, MAX_LIST_LIMIT);
}

export function sortNewestFirst(requests: ChangeRequest[]): ChangeRequest[] {
  return [...requests].sort((left, right) => (
    right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id)
  ));
}

function text(value: unknown, maxLength: number, label: string): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new ChangeRequestError(400, `${label} must be text.`);
  const trimmed = value.trim();
  if (trimmed.length > maxLength) throw new ChangeRequestError(400, `${label} is longer than ${maxLength} characters.`);
  return trimmed;
}

function person(actor: ChangePerson): ChangePerson {
  return { email: actor.email, name: actor.name };
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
