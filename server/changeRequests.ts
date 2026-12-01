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

export type ProposedChange = FileChange | JsonFieldsChange;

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
  kind: "file" | "json-fields";
  match: string;
  mediaType?: string;
  maxBytes?: number;
  image?: { maxWidth?: number; maxHeight?: number };
  fields?: string[];
  [extra: string]: unknown;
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
}

interface Caller extends ChangeActor {
  role: TeamRole;
}

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/;
const REQUEST_ID_PATTERN = /^cr_[A-Za-z0-9_-]{20,64}$/;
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
          projects
        });
      }
      if (!["list", "get", "blob", "catalogue"].includes(action)) {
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
      return ok({ catalogue: await store.getCatalogue(project) });
    }

    const body = record(request.body);
    if (!body) throw new ChangeRequestError(400, "Send a JSON object.");
    const action = typeof body.action === "string" ? body.action : "";
    if (!["blob.put", "blob.has", "propose", "withdraw", "decide", "applied", "catalogue.put"].includes(action)) {
      throw new ChangeRequestError(400, "Unknown game changes action.");
    }
    const project = knownProject(body.project, projects);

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
  newId: () => string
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
  const blobs = new Map<string, StoredBlob>();
  for (const change of changes) {
    if (change.kind !== "file") continue;
    const blob = blobs.get(change.sha256) || await store.getBlob(project, change.sha256);
    if (!blob) throw new ChangeRequestError(400, `Upload the file for ${change.path} before proposing it.`);
    blobs.set(change.sha256, blob);
    if (change.bytes !== blob.data.length || change.mediaType !== blob.mediaType) {
      throw new ChangeRequestError(400, `The size or type given for ${change.path} does not match the uploaded file.`);
    }
  }

  for (const change of changes) {
    const blob = change.kind === "file" ? blobs.get(change.sha256) : undefined;
    const problem = targetProblem(change, catalogue.targets, blob ? readPngSize(blob.data) : null);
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

  throw new ChangeRequestError(400, "A change has an unknown kind.");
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
  if (target.kind !== "file" && target.kind !== "json-fields") {
    throw new ChangeRequestError(400, `Target "${target.id}" has an unknown kind.`);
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
