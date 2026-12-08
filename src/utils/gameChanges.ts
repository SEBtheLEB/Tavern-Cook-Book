// Game changes: the Cook Book side of the STL Workshop change-source contract (stl.change-source/1).
// A teammate edits a linked entry here; the change is stored on the Cook Book backend as a pending
// request; the owner accepts or declines it here or in Workshop's Project Inbox. Workshop is the only
// thing that ever writes the game project.
//
// This module has no DOM, React or Vite dependency so it can be tested with node:test.

import type { GameLink, LoreEntry } from "../types";
import { richTextToPlainText } from "./richText";

export const GAME_PROJECT_ID = "tales-of-the-tavern";
export const GAME_CHANGES_ENDPOINT = "/api/changes";
export const DEFAULT_ICON_MAX_SIZE = 256;
export const BLOB_UPLOAD_MAX_BYTES = 3 * 1024 * 1024;
export const TEXT_VALUE_MAX_LENGTH = 4000;

// ---------------------------------------------------------------------------------------------
// Contract shapes
// ---------------------------------------------------------------------------------------------

export type ChangeState =
  | "pending"
  | "accepted"
  | "applied"
  | "declined"
  | "conflicted"
  | "superseded"
  | "withdrawn";

export const CHANGE_STATES: ChangeState[] = [
  "pending",
  "accepted",
  "applied",
  "declined",
  "conflicted",
  "superseded",
  "withdrawn"
];

export interface ChangePerson {
  email: string;
  name: string;
  accountId?: string;
}

export type ChangeFieldValue = string | number | boolean;

export interface FileChange {
  kind: "file";
  target: string;
  path: string;
  sha256: string;
  bytes: number;
  mediaType: string;
  baseSha256: string | null;
}

export interface JsonFieldsChange {
  kind: "json-fields";
  target: string;
  path: string;
  set: Record<string, ChangeFieldValue>;
  base: Record<string, ChangeFieldValue | null>;
}

// How a sprite sheet is cut and played, and the clip of a character's animation set it plays in.
export interface SheetGrid {
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
  frameCount: number;
  fps: number;
  loop: boolean;
}

export interface SpriteSheetChange {
  kind: "sprite-sheet";
  target: string;
  path: string;
  sha256: string;
  bytes: number;
  mediaType: string;
  baseSha256: string | null;
  // A sheet over 3 MB travels in parts; Workshop joins them.
  parts?: string[];
  sheet: SheetGrid & { set: string; clip: string; name?: string };
}

export type GameChange = FileChange | JsonFieldsChange | SpriteSheetChange;

export interface ChangeOrigin {
  kind: string;
  id: string;
  label: string;
  field: string;
}

export interface ChangeSubject {
  kind: string;
  id: string;
}

export interface ChangeDecision {
  decision: "accept" | "decline";
  by: ChangePerson;
  at: string;
  note: string;
  via: string;
  force: boolean;
}

export interface ChangeApplied {
  at: string;
  by: ChangePerson;
  result: "applied" | "conflicted";
  detail: string;
  backup: string;
}

export interface ChangeHistoryEvent {
  at: string;
  by: ChangePerson;
  event: string;
  note: string;
}

export interface ChangeRequest {
  format: string;
  id: string;
  project: string;
  revision: number;
  state: ChangeState;
  title: string;
  summary: string;
  origin: ChangeOrigin | null;
  subject: ChangeSubject | null;
  changes: GameChange[];
  author: ChangePerson;
  createdAt: string;
  updatedAt: string;
  decision: ChangeDecision | null;
  applied: ChangeApplied | null;
  history: ChangeHistoryEvent[];
}

export interface CatalogueTarget {
  id: string;
  kind: "file" | "json-fields" | "sprite-sheet";
  match: string;
  mediaType?: string;
  maxBytes?: number;
  image?: { maxWidth?: number; maxHeight?: number };
  fields?: string[];
}

export interface CatalogueFile {
  path: string;
  sha256: string;
  bytes: number;
  mediaType: string;
  width?: number;
  height?: number;
}

export interface CatalogueEntry {
  kind: string;
  id: string;
  label: string;
  fields: Record<string, unknown>;
  document: { path: string; sha256: string };
  files: Record<string, CatalogueFile>;
}

export interface Catalogue {
  format: string;
  project: string;
  publishedAt: string;
  publishedBy: ChangePerson;
  targets: CatalogueTarget[];
  // Game items and other things a Cook Book entry can link to.
  entries: CatalogueEntry[];
  // The characters' animation sets Workshop published for sprite sheets (kept apart: nothing links to them).
  animationSets: CatalogueAnimationSet[];
}

export interface CatalogueAnimationSet {
  id: string;
  label: string;
  clips: Array<{ id: string; name: string; kind: string }>;
}

export interface ChangeSourceInfo {
  format: string;
  source: { id: string; name: string };
  user: { email: string; name: string; role: string; accountId: string };
  projects: string[];
}

export interface ChangeProposal {
  title: string;
  summary: string;
  origin: ChangeOrigin;
  subject: ChangeSubject;
  changes: GameChange[];
}

// ---------------------------------------------------------------------------------------------
// Reading server answers defensively (never trust the shape; never crash the page on it)
// ---------------------------------------------------------------------------------------------

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const asText = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

const asCount = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0);

const isHex64 = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/i.test(value);

export function readChangePerson(value: unknown): ChangePerson {
  const source = asRecord(value) || {};
  return {
    email: asText(source.email).trim().toLowerCase(),
    name: asText(source.name).trim(),
    accountId: asText(source.accountId)
  };
}

function readFieldValues<T extends ChangeFieldValue | null>(value: unknown, allowNull: boolean): Record<string, T> {
  const source = asRecord(value) || {};
  const result: Record<string, T> = {};
  Object.entries(source).forEach(([key, item]) => {
    if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") result[key] = item as T;
    else if (allowNull && item === null) result[key] = null as T;
  });
  return result;
}

export function readGameChange(value: unknown): GameChange | null {
  const source = asRecord(value);
  if (!source) return null;
  const path = asText(source.path);
  if (!path) return null;
  if (source.kind === "file") {
    return {
      kind: "file",
      target: asText(source.target),
      path,
      sha256: asText(source.sha256).toLowerCase(),
      bytes: asCount(source.bytes),
      mediaType: asText(source.mediaType),
      baseSha256: isHex64(source.baseSha256) ? source.baseSha256.toLowerCase() : null
    };
  }
  if (source.kind === "sprite-sheet") {
    const sheet = asRecord(source.sheet) || {};
    const grid = readSheetGrid(sheet);
    if (!grid) return null;
    return {
      kind: "sprite-sheet",
      target: asText(source.target),
      path,
      sha256: asText(source.sha256).toLowerCase(),
      bytes: asCount(source.bytes),
      mediaType: asText(source.mediaType, "image/png"),
      baseSha256: isHex64(source.baseSha256) ? source.baseSha256.toLowerCase() : null,
      ...(Array.isArray(source.parts) ? { parts: source.parts.filter(isHex64).map((part) => part.toLowerCase()) } : {}),
      sheet: { set: asText(sheet.set), clip: asText(sheet.clip), ...(asText(sheet.name) ? { name: asText(sheet.name) } : {}), ...grid }
    };
  }
  if (source.kind === "json-fields") {
    return {
      kind: "json-fields",
      target: asText(source.target),
      path,
      set: readFieldValues<ChangeFieldValue>(source.set, false),
      base: readFieldValues<ChangeFieldValue | null>(source.base, true)
    };
  }
  return null;
}

export function readChangeRequest(value: unknown): ChangeRequest | null {
  const source = asRecord(value);
  if (!source) return null;
  const id = asText(source.id);
  const state = CHANGE_STATES.find((candidate) => candidate === source.state);
  if (!id || !state) return null;
  const origin = asRecord(source.origin);
  const subject = asRecord(source.subject);
  const decision = asRecord(source.decision);
  const applied = asRecord(source.applied);
  return {
    format: asText(source.format),
    id,
    project: asText(source.project),
    revision: asCount(source.revision),
    state,
    title: asText(source.title, "Untitled change"),
    summary: asText(source.summary),
    origin: origin
      ? { kind: asText(origin.kind), id: asText(origin.id), label: asText(origin.label), field: asText(origin.field) }
      : null,
    subject: subject && asText(subject.id) ? { kind: asText(subject.kind), id: asText(subject.id) } : null,
    changes: (Array.isArray(source.changes) ? source.changes : [])
      .map(readGameChange)
      .filter((change): change is GameChange => Boolean(change)),
    author: readChangePerson(source.author),
    createdAt: asText(source.createdAt),
    updatedAt: asText(source.updatedAt),
    decision: decision && (decision.decision === "accept" || decision.decision === "decline")
      ? {
          decision: decision.decision,
          by: readChangePerson(decision.by),
          at: asText(decision.at),
          note: asText(decision.note),
          via: asText(decision.via),
          force: decision.force === true
        }
      : null,
    applied: applied
      ? {
          at: asText(applied.at),
          by: readChangePerson(applied.by),
          result: applied.result === "conflicted" ? "conflicted" : "applied",
          detail: asText(applied.detail),
          backup: asText(applied.backup)
        }
      : null,
    history: (Array.isArray(source.history) ? source.history : [])
      .map((item) => {
        const event = asRecord(item);
        if (!event) return null;
        return {
          at: asText(event.at),
          by: readChangePerson(event.by),
          event: asText(event.event),
          note: asText(event.note)
        };
      })
      .filter((event): event is ChangeHistoryEvent => Boolean(event))
  };
}

/** A sheet's grid, or null when a number is missing. */
export function readSheetGrid(value: unknown): SheetGrid | null {
  const source = asRecord(value);
  if (!source) return null;
  const numbers = ["frameWidth", "frameHeight", "columns", "rows", "frameCount", "fps"] as const;
  if (numbers.some((key) => typeof source[key] !== "number" || !Number.isFinite(source[key] as number))) return null;
  return {
    frameWidth: source.frameWidth as number,
    frameHeight: source.frameHeight as number,
    columns: source.columns as number,
    rows: source.rows as number,
    frameCount: source.frameCount as number,
    fps: source.fps as number,
    loop: source.loop !== false
  };
}

export function readChangeRequests(value: unknown): ChangeRequest[] {
  return (Array.isArray(value) ? value : [])
    .map(readChangeRequest)
    .filter((request): request is ChangeRequest => Boolean(request));
}

function readCatalogueTarget(value: unknown): CatalogueTarget | null {
  const source = asRecord(value);
  if (!source) return null;
  const id = asText(source.id);
  const match = asText(source.match);
  if (!id || !match || (source.kind !== "file" && source.kind !== "json-fields" && source.kind !== "sprite-sheet")) return null;
  const image = asRecord(source.image);
  return {
    id,
    kind: source.kind,
    match,
    mediaType: asText(source.mediaType) || undefined,
    maxBytes: asCount(source.maxBytes) || undefined,
    image: image
      ? { maxWidth: asCount(image.maxWidth) || undefined, maxHeight: asCount(image.maxHeight) || undefined }
      : undefined,
    fields: Array.isArray(source.fields)
      ? source.fields.filter((field): field is string => typeof field === "string" && Boolean(field))
      : undefined
  };
}

function readCatalogueFile(value: unknown): CatalogueFile | null {
  const source = asRecord(value);
  if (!source) return null;
  const path = asText(source.path);
  if (!path) return null;
  return {
    path,
    sha256: isHex64(source.sha256) ? source.sha256.toLowerCase() : "",
    bytes: asCount(source.bytes),
    mediaType: asText(source.mediaType),
    width: asCount(source.width) || undefined,
    height: asCount(source.height) || undefined
  };
}

function readCatalogueEntry(value: unknown): CatalogueEntry | null {
  const source = asRecord(value);
  if (!source) return null;
  const id = asText(source.id);
  if (!id) return null;
  const document = asRecord(source.document) || {};
  const files: Record<string, CatalogueFile> = {};
  Object.entries(asRecord(source.files) || {}).forEach(([slot, file]) => {
    const parsed = readCatalogueFile(file);
    if (parsed) files[slot] = parsed;
  });
  return {
    kind: asText(source.kind, "item"),
    id,
    label: asText(source.label) || id,
    fields: asRecord(source.fields) || {},
    document: { path: asText(document.path), sha256: asText(document.sha256).toLowerCase() },
    files
  };
}

export function readCatalogue(value: unknown): Catalogue | null {
  const source = asRecord(value);
  if (!source) return null;
  return {
    format: asText(source.format),
    project: asText(source.project),
    publishedAt: asText(source.publishedAt),
    publishedBy: readChangePerson(source.publishedBy),
    targets: (Array.isArray(source.targets) ? source.targets : [])
      .map(readCatalogueTarget)
      .filter((target): target is CatalogueTarget => Boolean(target)),
    entries: (Array.isArray(source.entries) ? source.entries : [])
      .filter((entry) => asRecord(entry)?.kind !== "animation-set")
      .map(readCatalogueEntry)
      .filter((entry): entry is CatalogueEntry => Boolean(entry)),
    animationSets: (Array.isArray(source.entries) ? source.entries : []).flatMap((value): CatalogueAnimationSet[] => {
      const entry = asRecord(value);
      if (!entry || entry.kind !== "animation-set" || !asText(entry.id)) return [];
      const clips = (Array.isArray(entry.clips) ? entry.clips : []).flatMap((item) => {
        const clip = asRecord(item);
        return clip && asText(clip.id) ? [{ id: asText(clip.id), name: asText(clip.name) || asText(clip.id), kind: asText(clip.kind) }] : [];
      });
      return [{ id: asText(entry.id), label: asText(entry.label) || asText(entry.id), clips }];
    })
  };
}

// ---------------------------------------------------------------------------------------------
// HTTP client
// ---------------------------------------------------------------------------------------------

export class GameChangesError extends Error {
  status: number;
  // The current request, sent with a 409 when someone else changed it first.
  request: ChangeRequest | null;
  // True when the server did not answer with its own plain-sentence error.
  generic: boolean;

  constructor(message: string, status: number, options: { request?: ChangeRequest | null; generic?: boolean } = {}) {
    super(message);
    this.name = "GameChangesError";
    this.status = status;
    this.request = options.request || null;
    this.generic = options.generic === true;
  }
}

export const GAME_CHANGES_OFF_MESSAGE =
  "Game changes need a live connection to the team Cook Book. They are switched off in this view.";

export type GameChangesProblem = "off" | "notSetUp" | "signedOut" | "forbidden" | "conflict" | "error";

// 503 is the backend saying "not set up yet". A bare 404/405/501 is the route not existing at all
// (an older deployment), which reads the same to the person using the app.
export function classifyGameChangesError(error: unknown): GameChangesProblem {
  if (!(error instanceof GameChangesError)) return "error";
  if (error.status === -1) return "off";
  if (error.status === 503) return "notSetUp";
  if ((error.status === 404 || error.status === 405 || error.status === 501) && error.generic) return "notSetUp";
  if (error.status === 401) return "signedOut";
  if (error.status === 403) return "forbidden";
  if (error.status === 409) return "conflict";
  return "error";
}

export function gameChangesProblemMessage(problem: GameChangesProblem, fallback = "") {
  if (problem === "off") return GAME_CHANGES_OFF_MESSAGE;
  if (problem === "notSetUp") {
    return "Game changes aren't set up on the Cook Book server yet. Nothing is lost; this page will fill in once it is switched on.";
  }
  if (problem === "signedOut") return "Your Cook Book sign-in has expired. Sign in again to see and send game changes.";
  if (problem === "forbidden") return fallback || "Your account isn't allowed to do that.";
  if (problem === "conflict") return fallback || "Someone else updated this change first.";
  return fallback || "The Cook Book server didn't answer. Try again in a moment.";
}

function defaultStatusMessage(status: number) {
  if (status === 401) return "Sign in to the Cook Book first.";
  if (status === 403) return "Your account isn't allowed to do that.";
  if (status === 404) return "That change could not be found.";
  if (status === 409) return "Someone else updated this change first.";
  if (status === 413) return "That file is too large to send.";
  if (status === 503) return "Game changes aren't set up on the Cook Book server yet.";
  return "The Cook Book server couldn't complete that.";
}

export interface GameChangesClientOptions {
  // When true (hosted read-only viewer, Workshop Offline Preview) no request is ever made.
  disabled?: boolean | (() => boolean);
  // The stored Google credential, sent as a Bearer token the way cloud sync does.
  getCredential?: () => string;
  fetchImpl?: typeof fetch;
  endpoint?: string;
  project?: string;
}

export interface GameChangesClient {
  readonly project: string;
  isDisabled(): boolean;
  info(): Promise<ChangeSourceInfo>;
  list(options?: { state?: ChangeState[]; limit?: number }): Promise<ChangeRequest[]>;
  get(id: string): Promise<ChangeRequest>;
  blobUrl(sha256: string): string;
  catalogue(): Promise<Catalogue | null>;
  blobPut(input: { sha256: string; mediaType: string; base64: string }): Promise<{ sha256: string; bytes: number; existed: boolean }>;
  blobHas(sha256: string[]): Promise<string[]>;
  propose(request: ChangeProposal): Promise<{ request: ChangeRequest; superseded: string[] }>;
  withdraw(id: string, ifRevision: number): Promise<ChangeRequest>;
  decide(input: {
    id: string;
    decision: "accept" | "decline";
    ifRevision: number;
    note?: string;
    force?: boolean;
  }): Promise<ChangeRequest>;
  // Any other action of the contract (art requests, the library): the answer as sent, checked for ok.
  call(method: "GET" | "POST", data: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export function createGameChangesClient(options: GameChangesClientOptions = {}): GameChangesClient {
  const endpoint = options.endpoint || GAME_CHANGES_ENDPOINT;
  const project = options.project || GAME_PROJECT_ID;
  const isDisabled = () => (typeof options.disabled === "function" ? options.disabled() : options.disabled === true);

  const call = async (method: "GET" | "POST", data: Record<string, unknown>) => {
    if (isDisabled()) throw new GameChangesError(GAME_CHANGES_OFF_MESSAGE, -1, { generic: true });
    const fetchImpl = options.fetchImpl || globalThis.fetch;
    const credential = options.getCredential ? options.getCredential() : "";
    let url = endpoint;
    if (method === "GET") {
      const params = new URLSearchParams();
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
      });
      url = `${endpoint}?${params.toString()}`;
    }

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          ...(credential ? { Authorization: `Bearer ${credential}` } : {}),
          ...(method === "POST" ? { "Content-Type": "application/json" } : {})
        },
        body: method === "POST" ? JSON.stringify(data) : undefined
      });
    } catch {
      throw new GameChangesError("The Cook Book server didn't answer. Try again in a moment.", 0, { generic: true });
    }

    const answer = asRecord(await response.json().catch(() => null));
    const payload = answer || {};
    // Every real answer is JSON with ok: true. A page of HTML with status 200 (a dev server's
    // fallback page, an old deployment) means the route is not there: the same as "not set up".
    if (!response.ok || payload.ok !== true) {
      const serverMessage = asText(payload.error).trim();
      const status = response.ok ? (answer ? 400 : 501) : response.status;
      throw new GameChangesError(serverMessage || defaultStatusMessage(status), status, {
        request: readChangeRequest(payload.request),
        generic: !serverMessage
      });
    }
    return payload;
  };

  const requestFrom = (payload: Record<string, unknown>) => {
    const request = readChangeRequest(payload.request);
    if (!request) throw new GameChangesError("The Cook Book server sent an answer this app could not read.", 502, { generic: true });
    return request;
  };

  return {
    project,
    isDisabled,
    call: (method, data) => call(method, { project, ...data }),
    async info() {
      const payload = await call("GET", { action: "info" });
      const source = asRecord(payload.source) || {};
      const user = asRecord(payload.user) || {};
      return {
        format: asText(payload.format),
        source: { id: asText(source.id), name: asText(source.name) },
        user: {
          email: asText(user.email).trim().toLowerCase(),
          name: asText(user.name),
          role: asText(user.role),
          accountId: asText(user.accountId)
        },
        projects: Array.isArray(payload.projects)
          ? payload.projects.filter((item): item is string => typeof item === "string")
          : []
      };
    },
    async list(listOptions = {}) {
      const payload = await call("GET", {
        action: "list",
        project,
        state: listOptions.state?.length ? listOptions.state.join(",") : undefined,
        limit: listOptions.limit || 200
      });
      return readChangeRequests(payload.requests);
    },
    async get(id) {
      return requestFrom(await call("GET", { action: "get", project, id }));
    },
    blobUrl(sha256) {
      if (isDisabled() || !isHex64(sha256)) return "";
      const params = new URLSearchParams({ action: "blob", project, sha256: sha256.toLowerCase() });
      return `${endpoint}?${params.toString()}`;
    },
    async catalogue() {
      const payload = await call("GET", { action: "catalogue", project });
      return readCatalogue(payload.catalogue);
    },
    async blobPut(input) {
      const payload = await call("POST", { action: "blob.put", project, ...input });
      return {
        sha256: asText(payload.sha256, input.sha256).toLowerCase(),
        bytes: asCount(payload.bytes),
        existed: payload.existed === true
      };
    },
    async blobHas(sha256) {
      const payload = await call("POST", { action: "blob.has", project, sha256 });
      return Array.isArray(payload.missing)
        ? payload.missing.filter((item): item is string => typeof item === "string").map((item) => item.toLowerCase())
        : [];
    },
    async propose(request) {
      const payload = await call("POST", { action: "propose", project, request });
      return {
        request: requestFrom(payload),
        superseded: Array.isArray(payload.superseded)
          ? payload.superseded.filter((item): item is string => typeof item === "string")
          : []
      };
    },
    async withdraw(id, ifRevision) {
      return requestFrom(await call("POST", { action: "withdraw", project, id, ifRevision }));
    },
    async decide(input) {
      return requestFrom(await call("POST", {
        action: "decide",
        project,
        id: input.id,
        decision: input.decision,
        note: input.note?.trim() || undefined,
        force: input.force === true ? true : undefined,
        via: "source",
        ifRevision: input.ifRevision
      }));
    }
  };
}

// ---------------------------------------------------------------------------------------------
// States, wording and who may act
// ---------------------------------------------------------------------------------------------

export type ChangeSection = "waiting" | "accepted" | "history";

export function changeSection(state: ChangeState): ChangeSection {
  if (state === "pending" || state === "conflicted") return "waiting";
  if (state === "accepted") return "accepted";
  return "history";
}

export function groupChangeRequests(requests: ChangeRequest[]) {
  const groups: Record<ChangeSection, ChangeRequest[]> = { waiting: [], accepted: [], history: [] };
  requests.forEach((request) => groups[changeSection(request.state)].push(request));
  return groups;
}

export function countWaitingChanges(requests: ChangeRequest[]) {
  return requests.filter((request) => changeSection(request.state) === "waiting").length;
}

export function personLabel(person: ChangePerson | null | undefined, fallback = "someone") {
  if (!person) return fallback;
  return person.name || person.email || fallback;
}

export function formatChangeDate(iso: string) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function formatChangeDateTime(iso: string) {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

// One plain sentence for a request's state. No codes, no file names.
export function describeChangeState(request: ChangeRequest, formatDate: (iso: string) => string = formatChangeDate) {
  if (request.state === "pending") return "Waiting for approval";
  if (request.state === "accepted") return "Accepted — Workshop will apply it when the project is next open";
  if (request.state === "applied") {
    const since = formatDate(request.applied?.at || request.updatedAt);
    return since ? `In the game since ${since}` : "In the game";
  }
  if (request.state === "declined") {
    const by = request.decision?.decision === "decline" ? personLabel(request.decision.by, "") : "";
    const note = request.decision?.decision === "decline" ? request.decision.note.trim() : "";
    return `Declined${by ? ` by ${by}` : ""}${note ? `: ${note}` : ""}`;
  }
  if (request.state === "superseded") return "Replaced by a newer change";
  if (request.state === "conflicted") return "The game file changed since this was sent";
  const withdrawn = [...request.history].reverse().find((event) => /withdr/i.test(event.event));
  const by = withdrawn ? personLabel(withdrawn.by, "") : "";
  return `Withdrawn${by ? ` by ${by}` : ""}`;
}

export function changeStateShortLabel(state: ChangeState) {
  if (state === "pending") return "Waiting";
  if (state === "accepted") return "Accepted";
  if (state === "applied") return "In the game";
  if (state === "declined") return "Declined";
  if (state === "conflicted") return "Needs a decision";
  if (state === "superseded") return "Replaced";
  return "Withdrawn";
}

const HISTORY_EVENT_WORDS: Array<[RegExp, string]> = [
  [/^propos/i, "sent this change"],
  [/^accept/i, "accepted it"],
  [/^declin/i, "declined it"],
  [/^appl/i, "applied it in the game"],
  [/^conflict/i, "found the game file had changed"],
  [/^supersed/i, "replaced it with a newer change"],
  [/^withdr/i, "withdrew it"]
];

export function describeHistoryEvent(event: ChangeHistoryEvent) {
  const who = personLabel(event.by, "Someone");
  const known = HISTORY_EVENT_WORDS.find(([pattern]) => pattern.test(event.event));
  const words = known ? known[1] : event.event.replace(/[._-]+/g, " ").trim() || "updated it";
  // A newer change replaces an older one; the person on that event is the newer change's author.
  if (/^supersed/i.test(event.event)) return `${who} sent a newer change that replaces this one`;
  return `${who} ${words}`;
}

// The note a person wrote on an event. A "replaced" event only carries the newer request's
// reference, which means nothing to a reader, so it is left out.
export function historyEventNote(event: ChangeHistoryEvent) {
  return /^supersed/i.test(event.event) ? "" : event.note.trim();
}

export interface ChangeViewer {
  email: string;
  isAdmin: boolean;
}

export interface ChangeActions {
  accept: boolean;
  decline: boolean;
  applyAnyway: boolean;
  withdraw: boolean;
}

// Mirrors the contract's state table. The server enforces it; this only decides which buttons show.
export function changeActionsFor(request: ChangeRequest, viewer: ChangeViewer): ChangeActions {
  const email = viewer.email.trim().toLowerCase();
  const isAuthor = Boolean(email) && request.author.email.trim().toLowerCase() === email;
  return {
    accept: viewer.isAdmin && request.state === "pending",
    applyAnyway: viewer.isAdmin && request.state === "conflicted",
    decline: viewer.isAdmin && (request.state === "pending" || request.state === "accepted" || request.state === "conflicted"),
    withdraw: isAuthor && request.state === "pending"
  };
}

export const CHANGE_FIELD_LABELS: Record<string, string> = {
  name: "Name",
  description: "Description",
  category: "Category",
  type: "Type"
};

export function changeFieldLabel(field: string) {
  return CHANGE_FIELD_LABELS[field] || field.replace(/([A-Z])/g, " $1").replace(/[_-]+/g, " ").replace(/^./, (letter) => letter.toUpperCase());
}

// ---------------------------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------------------------

const BLOCKED_PATH_FOLDERS = new Set([".stl", ".git", "node_modules", "builds"]);
// Keep these three in step with server/changeRequests.ts (`projectPathProblem`): the backend refuses
// any other path, so a change is never built for one (tests/game-changes.test.ts compares the two).
const PATH_SEGMENT_PATTERN = /^[A-Za-z0-9 _.()+-]+$/;
const WINDOWS_DEVICE_NAME_PATTERN = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const PROJECT_MANIFEST_NAME = "stl.project.json";

// The path rules the backend applies to a proposed change: project-relative, forward slashes, no
// way out, plain ASCII folder and file names, never a Windows device name or the project file.
export function isSafeProjectPath(path: string) {
  if (typeof path !== "string" || !path || path.length > 400) return false;
  if (path.startsWith("/")) return false;
  return path.split("/").every((segment) => (
    PATH_SEGMENT_PATTERN.test(segment)
    && segment !== "."
    && segment !== ".."
    && segment === segment.trim()
    && !segment.endsWith(".")
    && !BLOCKED_PATH_FOLDERS.has(segment.toLowerCase())
    && !WINDOWS_DEVICE_NAME_PATTERN.test(segment.split(".")[0].trimEnd())
    && segment.toLowerCase() !== PROJECT_MANIFEST_NAME
  ));
}

// `*` matches within one path segment, `**` across segments.
export function globMatches(pattern: string, path: string) {
  let source = "";
  for (let index = 0; index < pattern.length; index += 1) {
    const char = pattern[index];
    if (char === "*") {
      if (pattern[index + 1] === "*") {
        index += 1;
        if (pattern[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else {
      source += char.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${source}$`).test(path);
}

export function fileNameFromPath(path: string) {
  return path.split("/").filter(Boolean).pop() || path;
}

export function findChangeTarget(
  targets: CatalogueTarget[],
  kind: CatalogueTarget["kind"],
  path: string
): CatalogueTarget | null {
  if (!isSafeProjectPath(path)) return null;
  return targets.find((target) => target.kind === kind && globMatches(target.match, path)) || null;
}

// ---------------------------------------------------------------------------------------------
// Bytes, hashes and icon sizing
// ---------------------------------------------------------------------------------------------

export async function sha256Hex(bytes: Uint8Array | ArrayBuffer) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", view as unknown as BufferSource);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const chunk = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunk));
  }
  return btoa(binary);
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Width and height from a PNG header, or null when the bytes are not a PNG.
export function readPngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  if (PNG_SIGNATURE.some((value, index) => bytes[index] !== value)) return null;
  if (String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

export interface IconLimits {
  maxWidth: number;
  maxHeight: number;
  maxBytes: number;
}

export function iconLimitsForTarget(target: CatalogueTarget | null | undefined): IconLimits {
  const positive = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 0);
  return {
    maxWidth: positive(target?.image?.maxWidth) || DEFAULT_ICON_MAX_SIZE,
    maxHeight: positive(target?.image?.maxHeight) || DEFAULT_ICON_MAX_SIZE,
    maxBytes: Math.min(positive(target?.maxBytes) || BLOB_UPLOAD_MAX_BYTES, BLOB_UPLOAD_MAX_BYTES)
  };
}

// Fit inside the box keeping the aspect ratio. Never upscales; never returns less than 1 pixel.
export function fitWithin(width: number, height: number, maxWidth: number, maxHeight: number) {
  const safeWidth = Math.max(1, Math.floor(width) || 1);
  const safeHeight = Math.max(1, Math.floor(height) || 1);
  const boxWidth = Math.max(1, Math.floor(maxWidth) || 1);
  const boxHeight = Math.max(1, Math.floor(maxHeight) || 1);
  const scale = Math.min(1, boxWidth / safeWidth, boxHeight / safeHeight);
  return {
    width: Math.max(1, Math.min(boxWidth, Math.round(safeWidth * scale))),
    height: Math.max(1, Math.min(boxHeight, Math.round(safeHeight * scale))),
    scale
  };
}

// A PNG that already fits can be sent untouched, which keeps "same as the game" detectable by hash.
export function pngFitsLimits(bytes: Uint8Array, limits: IconLimits) {
  const size = readPngSize(bytes);
  return Boolean(size) && size!.width <= limits.maxWidth && size!.height <= limits.maxHeight && bytes.length <= limits.maxBytes;
}

// ---------------------------------------------------------------------------------------------
// Game links on entries
// ---------------------------------------------------------------------------------------------

const cleanLinkPart = (value: unknown, maxLength: number) =>
  typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export function normalizeGameLink(value: unknown): GameLink | undefined {
  const source = asRecord(value);
  if (!source) return undefined;
  const project = cleanLinkPart(source.project, 64);
  const kind = cleanLinkPart(source.kind, 64);
  const id = cleanLinkPart(source.id, 200);
  if (!project || !kind || !id) return undefined;
  const label = cleanLinkPart(source.label, 200);
  return label ? { project, kind, id, label } : { project, kind, id };
}

export function gameLinkFor(entry: CatalogueEntry, project = GAME_PROJECT_ID): GameLink {
  return { project, kind: entry.kind, id: entry.id, label: entry.label };
}

export function findCatalogueEntry(catalogue: Catalogue | null | undefined, link: GameLink | null | undefined) {
  if (!catalogue || !link) return null;
  return catalogue.entries.find((entry) => entry.kind === link.kind && entry.id === link.id) || null;
}

const ITEM_TYPE_PATTERN =
  /item|artifact|tool|collectible|ingredient|drop|substitute|recipe|meal|menu|dish|broth|tonic|ale|drink|consumable|weapon|equipment|charm|food/i;

// The entries that can stand for something in the game's inventory: the Pantry's ingredients and
// meals, and item/tool/artifact entries (the same type words the Items, Ingredients and Recipes views use).
export function isItemLikeEntry(entry: Pick<LoreEntry, "category" | "type">) {
  if (/character/i.test(entry.category) || /character/i.test(entry.type)) return false;
  if (/system|quest|timeline|secret/i.test(entry.type)) return false;
  return entry.category === "Food & Inventory" || ITEM_TYPE_PATTERN.test(entry.type);
}

const normalizeMatchName = (value: unknown) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[_\-./]+/g, " ")
    .replace(/[^a-z0-9 ]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

const singular = (word: string) => (word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word);

const matchTokens = (value: unknown) => normalizeMatchName(value).split(" ").filter(Boolean).map(singular);

function nameScore(left: unknown, right: unknown) {
  const a = matchTokens(left);
  const b = matchTokens(right);
  if (!a.length || !b.length) return 0;
  if (a.join(" ") === b.join(" ")) return 1;
  const setB = new Set(b);
  const shared = a.filter((token) => setB.has(token)).length;
  const union = new Set([...a, ...b]).size;
  return union ? shared / union : 0;
}

function catalogueNameScore(title: string, entry: CatalogueEntry) {
  return Math.max(
    nameScore(title, entry.label),
    nameScore(title, entry.fields.name),
    nameScore(title, entry.id) * 0.98
  );
}

// Best guess at which game item an entry is, by name. Null when nothing is a confident match.
export function suggestCatalogueEntry(title: string, entries: CatalogueEntry[], kind = ""): CatalogueEntry | null {
  let best: CatalogueEntry | null = null;
  let bestScore = 0;
  entries.forEach((entry) => {
    if (kind && entry.kind !== kind) return;
    const score = catalogueNameScore(title, entry);
    if (score > bestScore) {
      best = entry;
      bestScore = score;
    }
  });
  return bestScore >= 0.66 ? best : null;
}

// Picker search: every entry when the query is empty, otherwise name matches, best first.
export function searchCatalogue(entries: CatalogueEntry[], query: string): CatalogueEntry[] {
  const needle = normalizeMatchName(query);
  const sorted = [...entries].sort((a, b) => a.label.localeCompare(b.label));
  if (!needle) return sorted;
  return sorted
    .map((entry) => {
      const haystacks = [entry.label, entry.fields.name, entry.id, entry.fields.category, entry.fields.type].map(normalizeMatchName);
      const rank = haystacks[0].startsWith(needle) ? 0 : haystacks.slice(0, 3).some((text) => text.includes(needle)) ? 1 : haystacks.some((text) => text.includes(needle)) ? 2 : -1;
      return { entry, rank };
    })
    .filter((item) => item.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((item) => item.entry);
}

// ---------------------------------------------------------------------------------------------
// Comparing a linked entry with the game, and building requests
// ---------------------------------------------------------------------------------------------

export type GameChangePart = "icon" | "name" | "description";

export const GAME_CHANGE_PART_LABELS: Record<GameChangePart, string> = {
  icon: "Icon",
  name: "Name",
  description: "Description"
};

export function normalizeGameText(value: unknown) {
  return String(value ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .trim();
}

// The description an item-like entry shows the public: Public Description when it has one,
// otherwise the Summary (the Pantry writes its ingredient and meal text there).
export function entryGameDescription(entry: Pick<LoreEntry, "publicDescription" | "summary">) {
  const publicText = normalizeGameText(richTextToPlainText(entry.publicDescription || ""));
  if (publicText) return { field: "publicDescription", label: "Public Description", text: publicText };
  return { field: "summary", label: "Summary", text: normalizeGameText(richTextToPlainText(entry.summary || "")) };
}

export function entryGameName(entry: Pick<LoreEntry, "title">) {
  return normalizeGameText(entry.title).replace(/\n+/g, " ");
}

export function entryGameIconUrl(entry: Pick<LoreEntry, "media">) {
  return String(entry.media?.iconImage || "").trim();
}

export interface GameTextDiff {
  field: "name" | "description";
  label: string;
  sourceLabel: string;
  sourceField: string;
  current: string;
  proposed: string;
  differs: boolean;
  // Why this cannot be sent, in plain words; empty when it can.
  blocked: string;
}

export interface GameIconDiff {
  path: string;
  current: CatalogueFile | null;
  // The entry's icon image address; empty when the entry has no icon yet.
  proposedUrl: string;
  limits: IconLimits;
  // Why the game cannot take an icon for this item at all, in plain words; empty when it can.
  blocked: string;
}

export interface EntryGameDiff {
  name: GameTextDiff;
  description: GameTextDiff;
  icon: GameIconDiff;
}

function textDiff(
  field: "name" | "description",
  catalogueEntry: CatalogueEntry,
  targets: CatalogueTarget[],
  proposed: string,
  sourceField: string,
  sourceLabel: string
): GameTextDiff {
  const current = normalizeGameText(catalogueEntry.fields[field]);
  const target = findChangeTarget(targets, "json-fields", catalogueEntry.document.path);
  let blocked = "";
  if (!target || !(target.fields || []).includes(field)) {
    blocked = `The game doesn't take ${field} changes for this item.`;
  } else if (!proposed) {
    blocked = `This entry has no ${field} to send.`;
  } else if (proposed.length > TEXT_VALUE_MAX_LENGTH) {
    blocked = `That ${field} is too long to send (${TEXT_VALUE_MAX_LENGTH} characters at most).`;
  }
  return {
    field,
    label: GAME_CHANGE_PART_LABELS[field],
    sourceLabel,
    sourceField,
    current,
    proposed,
    differs: !blocked && proposed !== current,
    blocked
  };
}

export function compareEntryWithGame(
  entry: Pick<LoreEntry, "title" | "publicDescription" | "summary" | "media">,
  catalogueEntry: CatalogueEntry,
  targets: CatalogueTarget[]
): EntryGameDiff {
  const description = entryGameDescription(entry);
  const iconFile = catalogueEntry.files.icon || null;
  const iconTarget = iconFile ? findChangeTarget(targets, "file", iconFile.path) : null;
  const proposedUrl = entryGameIconUrl(entry);
  let iconBlocked = "";
  if (!iconFile) iconBlocked = "This game item has no icon file to replace yet.";
  else if (!iconTarget) iconBlocked = "The game doesn't take icon changes for this item.";
  else if (iconTarget.mediaType && iconTarget.mediaType !== "image/png") iconBlocked = "The game expects a different kind of file for this icon.";
  return {
    name: textDiff("name", catalogueEntry, targets, entryGameName(entry), "title", "Title"),
    description: textDiff("description", catalogueEntry, targets, description.text, description.field, description.label),
    icon: {
      path: iconFile?.path || "",
      current: iconFile && iconFile.sha256 ? iconFile : null,
      proposedUrl,
      limits: iconLimitsForTarget(iconTarget),
      blocked: iconBlocked
    }
  };
}

// A json-fields change holding only the values that differ from the game. Null when nothing does.
export function buildTextChange(
  catalogueEntry: CatalogueEntry,
  targets: CatalogueTarget[],
  values: Partial<Record<"name" | "description", string>>
): JsonFieldsChange | null {
  const path = catalogueEntry.document.path;
  const target = findChangeTarget(targets, "json-fields", path);
  if (!target) return null;
  const allowed = new Set(target.fields || []);
  const set: Record<string, ChangeFieldValue> = {};
  const base: Record<string, ChangeFieldValue | null> = {};
  (Object.entries(values) as Array<["name" | "description", string | undefined]>).forEach(([field, value]) => {
    if (typeof value !== "string" || !allowed.has(field)) return;
    const proposed = normalizeGameText(value);
    if (!proposed || proposed.length > TEXT_VALUE_MAX_LENGTH) return;
    const raw = catalogueEntry.fields[field];
    if (proposed === normalizeGameText(raw)) return;
    set[field] = proposed;
    base[field] = typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean" ? raw : null;
  });
  return Object.keys(set).length ? { kind: "json-fields", target: target.id, path, set, base } : null;
}

// A file change for the item's icon. Null when the game already has these exact bytes.
export function buildIconChange(
  catalogueEntry: CatalogueEntry,
  targets: CatalogueTarget[],
  icon: { sha256: string; bytes: number }
): FileChange | null {
  const file = catalogueEntry.files.icon;
  if (!file || !isHex64(icon.sha256)) return null;
  const target = findChangeTarget(targets, "file", file.path);
  if (!target) return null;
  const sha256 = icon.sha256.toLowerCase();
  if (file.sha256 && file.sha256 === sha256) return null;
  return {
    kind: "file",
    target: target.id,
    path: file.path,
    sha256,
    bytes: icon.bytes,
    mediaType: "image/png",
    baseSha256: file.sha256 || null
  };
}

const joinWords = (words: string[]) =>
  words.length <= 1 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

const clip = (value: string, maxLength: number) => (value.length > maxLength ? `${value.slice(0, maxLength - 1).trimEnd()}…` : value);

export function buildChangeProposal(
  entry: Pick<LoreEntry, "id" | "title">,
  catalogueEntry: CatalogueEntry,
  change: FileChange | JsonFieldsChange,
  sourceFields: string[] = []
): ChangeProposal {
  const entryName = entryGameName(entry) || catalogueEntry.label;
  const parts = change.kind === "file" ? ["icon"] : Object.keys(change.set);
  const what = joinWords(parts.map((part) => changeFieldLabel(part).toLowerCase()));
  let summary = "";
  if (change.kind === "file") {
    summary = `New icon for ${catalogueEntry.label} from the Cook Book entry “${entryName}”.`;
  } else if (parts.length === 1 && parts[0] === "name") {
    summary = `Rename “${String(change.base.name ?? catalogueEntry.label)}” to “${String(change.set.name)}”.`;
  } else {
    summary = `New ${what} for ${catalogueEntry.label} from the Cook Book entry “${entryName}”.`;
  }
  return {
    title: clip(`${entryName} ${what}`, 160),
    summary: clip(summary, 2000),
    origin: {
      kind: "entry",
      id: entry.id,
      label: clip(entryName, 160),
      field: change.kind === "file" ? "iconImage" : sourceFields.join(",") || parts.join(",")
    },
    subject: { kind: catalogueEntry.kind, id: catalogueEntry.id },
    changes: [change]
  };
}

export type SkipReason = "same" | "waiting" | "blocked";

export interface SkippedPart {
  part: GameChangePart;
  reason: SkipReason;
  message: string;
}

// True when a request that is still on its way already proposes exactly this content for this file.
export function changeAlreadyWaiting(requests: ChangeRequest[], change: GameChange) {
  return requests.some((request) => {
    if (request.state !== "pending" && request.state !== "accepted") return false;
    return request.changes.some((existing) => {
      if (existing.kind !== change.kind || existing.path !== change.path) return false;
      if (existing.kind === "file" && change.kind === "file") return existing.sha256 === change.sha256;
      if (existing.kind === "json-fields" && change.kind === "json-fields") {
        return Object.entries(change.set).every(([field, value]) => existing.set[field] === value);
      }
      return false;
    });
  });
}

export interface EntryProposalPlan {
  proposals: ChangeProposal[];
  skipped: SkippedPart[];
}

// Builds the requests for the parts a person ticked. The icon and the text go as separate requests so
// the owner can accept one and decline the other. Anything equal to the game is skipped, with the reason.
export function planEntryProposals(input: {
  entry: Pick<LoreEntry, "id" | "title" | "publicDescription" | "summary" | "media">;
  catalogueEntry: CatalogueEntry;
  targets: CatalogueTarget[];
  parts: Partial<Record<GameChangePart, boolean>>;
  icon?: { sha256: string; bytes: number } | null;
  waiting?: ChangeRequest[];
}): EntryProposalPlan {
  const { entry, catalogueEntry, targets, parts } = input;
  const waiting = input.waiting || [];
  const diff = compareEntryWithGame(entry, catalogueEntry, targets);
  const proposals: ChangeProposal[] = [];
  const skipped: SkippedPart[] = [];

  if (parts.icon) {
    if (diff.icon.blocked) {
      skipped.push({ part: "icon", reason: "blocked", message: diff.icon.blocked });
    } else if (input.icon) {
      const change = buildIconChange(catalogueEntry, targets, input.icon);
      if (!change) skipped.push({ part: "icon", reason: "same", message: "The game already has this icon." });
      else if (changeAlreadyWaiting(waiting, change)) skipped.push({ part: "icon", reason: "waiting", message: "This icon is already waiting for approval." });
      else proposals.push(buildChangeProposal(entry, catalogueEntry, change));
    }
  }

  const values: Partial<Record<"name" | "description", string>> = {};
  const sourceFields: string[] = [];
  (["name", "description"] as const).forEach((part) => {
    if (!parts[part]) return;
    const text = diff[part];
    if (text.blocked) skipped.push({ part, reason: "blocked", message: text.blocked });
    else if (!text.differs) skipped.push({ part, reason: "same", message: `The game already has this ${part}.` });
    else {
      values[part] = text.proposed;
      sourceFields.push(text.sourceField);
    }
  });
  const textChange = buildTextChange(catalogueEntry, targets, values);
  if (textChange) {
    if (changeAlreadyWaiting(waiting, textChange)) {
      (Object.keys(textChange.set) as Array<"name" | "description">).forEach((part) =>
        skipped.push({ part, reason: "waiting", message: `This ${part} is already waiting for approval.` })
      );
    } else {
      proposals.push(buildChangeProposal(entry, catalogueEntry, textChange, sourceFields));
    }
  }

  return { proposals, skipped };
}

// ---------------------------------------------------------------------------------------------
// Noticing local edits to linked entries
// ---------------------------------------------------------------------------------------------

export interface LinkedEntryEdit {
  entry: LoreEntry;
  changed: Record<GameChangePart, boolean>;
}

// Which linked entries had their icon, name or description changed between two versions of the entries list.
// Entries that were just created or just linked are not edits.
export function diffLinkedEntries(previous: LoreEntry[], next: LoreEntry[]): LinkedEntryEdit[] {
  if (previous === next) return [];
  const edits: LinkedEntryEdit[] = [];
  let previousById: Map<string, LoreEntry> | null = null;
  next.forEach((entry) => {
    if (!entry.gameLink) return;
    if (!previousById) previousById = new Map(previous.map((item) => [item.id, item] as const));
    const before = previousById.get(entry.id);
    if (!before || before === entry) return;
    const changed = {
      icon: entryGameIconUrl(before) !== entryGameIconUrl(entry),
      name: entryGameName(before) !== entryGameName(entry),
      description: entryGameDescription(before).text !== entryGameDescription(entry).text
    };
    if (changed.icon || changed.name || changed.description) edits.push({ entry, changed });
  });
  return edits;
}

type LinkedEntryListener = (edits: LinkedEntryEdit[]) => void;
const linkedEntryListeners = new Set<LinkedEntryListener>();

export function subscribeLinkedEntryEdits(listener: LinkedEntryListener) {
  linkedEntryListeners.add(listener);
  return () => {
    linkedEntryListeners.delete(listener);
  };
}

// Called by the app shell for local (not remote) database changes. Costs nothing unless the
// game-changes UI is mounted and listening.
export function announceLocalEntryChanges(previous: { entries: LoreEntry[] }, next: { entries: LoreEntry[] }) {
  if (!linkedEntryListeners.size || previous.entries === next.entries) return;
  const edits = diffLinkedEntries(previous.entries, next.entries);
  if (!edits.length) return;
  linkedEntryListeners.forEach((listener) => {
    try {
      listener(edits);
    } catch {
      // A prompt failing to show must never break saving the entry.
    }
  });
}

// ---------------------------------------------------------------------------------------------
// "Not now" and "already handled" memory (per browser)
// ---------------------------------------------------------------------------------------------

export const GAME_CHANGE_MEMORY_KEY = "tavern-cook-book:game-change-memory";
const MEMORY_LIMIT = 400;

export type GameChangeMemory = Record<string, string>;

export function valueFingerprint(value: string) {
  let first = 0xdeadbeef ^ value.length;
  let second = 0x41c6ce57 ^ value.length;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  return `${value.length.toString(36)}-${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`;
}

const memoryKey = (entryId: string, part: GameChangePart) => `${entryId}|${part}`;

// True when this exact value was already sent, found equal to the game, or answered with "Not now".
export function isValueRemembered(memory: GameChangeMemory, entryId: string, part: GameChangePart, value: string) {
  return Boolean(value) && memory[memoryKey(entryId, part)] === valueFingerprint(value);
}

export function rememberValue(memory: GameChangeMemory, entryId: string, part: GameChangePart, value: string): GameChangeMemory {
  const next = { ...memory };
  delete next[memoryKey(entryId, part)];
  next[memoryKey(entryId, part)] = valueFingerprint(value);
  const keys = Object.keys(next);
  keys.slice(0, Math.max(0, keys.length - MEMORY_LIMIT)).forEach((key) => delete next[key]);
  return next;
}

export function loadGameChangeMemory(): GameChangeMemory {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(GAME_CHANGE_MEMORY_KEY) || "{}") as unknown;
    const source = asRecord(parsed) || {};
    const memory: GameChangeMemory = {};
    Object.entries(source).forEach(([key, value]) => {
      if (typeof value === "string") memory[key] = value;
    });
    return memory;
  } catch {
    return {};
  }
}

export function saveGameChangeMemory(memory: GameChangeMemory) {
  try {
    globalThis.localStorage?.setItem(GAME_CHANGE_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Only a convenience: without it the app asks again next time.
  }
}

// The value each part is remembered by: the icon by its image address, text by its plain text.
export function partValue(entry: Pick<LoreEntry, "title" | "publicDescription" | "summary" | "media">, part: GameChangePart) {
  if (part === "icon") return entryGameIconUrl(entry);
  if (part === "name") return entryGameName(entry);
  return entryGameDescription(entry).text;
}
