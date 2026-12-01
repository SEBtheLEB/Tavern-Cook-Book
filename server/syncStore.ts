import { supabaseBackendHeaders, supabaseBackendKey } from "./supabaseCredentials.js";

export type SyncScope = "published" | "user" | "settings" | "health";
export type SyncProvider = "supabase" | "github" | "none";

export interface SyncEnvelope<T = unknown> {
  updatedAt: string;
  updatedBy: string;
  payload: T;
}

interface GitHubContentFile {
  content?: string;
  encoding?: string;
  sha?: string;
}

export interface SyncReadResult {
  data: unknown;
  version: string;
}

export interface SyncWriteResult {
  skipped: boolean;
  version: string;
}

interface SupabaseSyncRow {
  updated_at?: string;
  updated_by?: string;
  payload?: unknown;
}

const DEFAULT_REPO = "SEBtheLEB/Tavern-Cook-Book";
const DEFAULT_BRANCH = "tavern-sync";
const DEFAULT_SUPABASE_TABLE = "tavern_sync_documents";
const SYNC_ROOT = "sync/tavern-cook-book";

export async function readSyncJson(scope: SyncScope, email: string): Promise<SyncReadResult | null> {
  if (isSupabaseConfigured()) {
    const key = syncDocumentKey(scope, email);
    const supabaseFile = await readSupabaseJson(scope, key);
    if (supabaseFile) return supabaseFile;

    const githubFile = syncToken() ? await readGitHubJson(syncPath(scope, email)) : null;
    if (githubFile?.data) {
      await migrateGitHubEnvelopeToSupabase(scope, key, githubFile.data);
      return { data: githubFile.data, version: githubFile.sha };
    }
    return null;
  }

  if (syncToken()) {
    const githubFile = await readGitHubJson(syncPath(scope, email));
    return githubFile ? { data: githubFile.data, version: githubFile.sha } : null;
  }
  return null;
}

export async function writeSyncJson(scope: SyncScope, email: string, envelope: SyncEnvelope, message: string): Promise<SyncWriteResult> {
  if (isSupabaseConfigured()) {
    return writeSupabaseJson(scope, syncDocumentKey(scope, email), envelope);
  }
  const result = await writeGitHubJson(syncPath(scope, email), envelope, message);
  return { skipped: result.skipped, version: result.sha };
}

async function migrateGitHubEnvelopeToSupabase(scope: SyncScope, key: string, value: unknown) {
  if (!value || typeof value !== "object") return;
  const envelope = value as Partial<SyncEnvelope>;
  await writeSupabaseJson(scope, key, {
    updatedAt: typeof envelope.updatedAt === "string" ? envelope.updatedAt : new Date().toISOString(),
    updatedBy: typeof envelope.updatedBy === "string" ? envelope.updatedBy : "github-migration",
    payload: envelope.payload && typeof envelope.payload === "object" ? envelope.payload : {}
  });
}

async function readSupabaseJson(scope: SyncScope, key: string): Promise<SyncReadResult | null> {
  const params = new URLSearchParams({
    scope: `eq.${scope}`,
    document_key: `eq.${key}`,
    select: "updated_at,updated_by,payload",
    limit: "1"
  });
  const response = await fetch(`${supabaseRestBaseUrl()}/${encodeURIComponent(supabaseTable())}?${params.toString()}`, {
    headers: supabaseHeaders()
  });

  if (!response.ok) throw new Error(await supabaseError(response, "Could not read Supabase sync document."));
  const rows = await response.json() as SupabaseSyncRow[];
  const row = rows[0];
  if (!row) return null;

  return {
    data: supabaseRowToEnvelope(row),
    version: row.updated_at || ""
  };
}

async function writeSupabaseJson(scope: SyncScope, key: string, envelope: SyncEnvelope): Promise<SyncWriteResult> {
  const response = await fetch(`${supabaseRestBaseUrl()}/${encodeURIComponent(supabaseTable())}?on_conflict=scope,document_key`, {
    method: "POST",
    headers: {
      ...supabaseHeaders(),
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=representation"
    },
    body: JSON.stringify([{
      scope,
      document_key: key,
      updated_at: envelope.updatedAt,
      updated_by: envelope.updatedBy,
      payload: envelope.payload
    }])
  });

  if (!response.ok) throw new Error(await supabaseError(response, "Could not write Supabase sync document."));
  const rows = await response.json() as SupabaseSyncRow[];
  return {
    skipped: false,
    version: rows[0]?.updated_at || envelope.updatedAt
  };
}

function supabaseRowToEnvelope(row: SupabaseSyncRow): SyncEnvelope {
  return {
    updatedAt: typeof row.updated_at === "string" ? row.updated_at : "",
    updatedBy: typeof row.updated_by === "string" ? row.updated_by : "",
    payload: row.payload && typeof row.payload === "object" ? row.payload : {}
  };
}

function supabaseHeaders() {
  return supabaseBackendHeaders(true);
}

export async function supabaseError(response: Response, fallback: string) {
  try {
    const payload = await response.json() as { message?: string; details?: string; hint?: string; code?: string };
    return [fallback, payload.message, payload.details, payload.hint, payload.code ? `(${payload.code})` : ""]
      .filter(Boolean)
      .join(" ");
  } catch {
    return fallback;
  }
}

async function readGitHubJson(path: string): Promise<{ data: unknown; sha: string } | null> {
  const raw = await readGitHubRaw(path);
  if (!raw) return null;
  const content = raw.content.trim();
  if (!content) return null;
  try {
    return {
      data: JSON.parse(content),
      sha: raw.sha
    };
  } catch (error) {
    throw new Error(
      `Sync file ${path} contains invalid JSON. ${error instanceof Error ? error.message : "Could not parse file."}`
    );
  }
}

async function readGitHubRaw(path: string): Promise<{ content: string; sha: string } | null> {
  const response = await fetch(gitHubContentsUrl(path), {
    headers: gitHubHeaders()
  });

  if (response.status === 404) return null;
  if (!response.ok) throw new Error(await gitHubError(response, "Could not read sync file."));

  const file = await response.json() as GitHubContentFile;
  return {
    content: decodeGitHubContent(file) || (file.sha ? await readGitHubBlob(file.sha) : ""),
    sha: file.sha || ""
  };
}

async function readGitHubBlob(sha: string) {
  const response = await fetch(gitHubBlobUrl(sha), {
    headers: gitHubHeaders()
  });

  if (!response.ok) throw new Error(await gitHubError(response, "Could not read large sync file."));

  const blob = await response.json() as GitHubContentFile;
  return decodeGitHubContent(blob);
}

async function writeGitHubJson(path: string, value: unknown, message: string) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const current = await readGitHubRaw(path);
    const content = `${JSON.stringify(value, null, 2)}\n`;
    if (current?.content === content) {
      return { skipped: true, sha: current.sha };
    }

    const response = await fetch(gitHubContentsUrl(path), {
      method: "PUT",
      headers: {
        ...gitHubHeaders(),
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        message,
        content: Buffer.from(content, "utf8").toString("base64"),
        branch: syncBranch(),
        sha: current?.sha || undefined
      })
    });

    if (response.ok) {
      const result = await response.json() as { content?: { sha?: string } };
      return { skipped: false, sha: result.content?.sha || "" };
    }

    if (response.status === 409 && attempt < 3) {
      await wait(150 * attempt);
      continue;
    }

    throw new Error(await gitHubError(response, "Could not write sync file."));
  }

  throw new Error("Could not write sync file.");
}

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function decodeGitHubContent(file: GitHubContentFile) {
  if (!file.content) return "";
  const normalized = file.content.replace(/\s/g, "");
  return Buffer.from(normalized, file.encoding === "base64" ? "base64" : "utf8").toString("utf8");
}

function gitHubContentsUrl(path: string) {
  const [owner, repo] = syncRepo().split("/");
  const encodedPath = path.split("/").map((part) => encodeURIComponent(part)).join("/");
  const params = new URLSearchParams({ ref: syncBranch() });
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?${params.toString()}`;
}

function gitHubBlobUrl(sha: string) {
  const [owner, repo] = syncRepo().split("/");
  return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${encodeURIComponent(sha)}`;
}

function gitHubHeaders() {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${syncToken()}`,
    "User-Agent": "the-tavern-cook-book-sync",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

async function gitHubError(response: Response, fallback: string) {
  try {
    const payload = await response.json() as { message?: string };
    return payload.message ? `${fallback} ${payload.message}` : fallback;
  } catch {
    return fallback;
  }
}

function syncPath(scope: SyncScope, email: string) {
  if (scope === "published") return `${SYNC_ROOT}/published.json`;
  if (scope === "settings") return `${SYNC_ROOT}/settings.json`;
  return `${SYNC_ROOT}/users/${safeEmailFileName(email)}.json`;
}

function syncDocumentKey(scope: SyncScope, email: string) {
  if (scope === "published" || scope === "settings") return "team";
  return normalizeEmail(email);
}

function safeEmailFileName(email: string) {
  return Buffer.from(normalizeEmail(email), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function syncToken() {
  return (process.env.TAVERN_SYNC_GITHUB_TOKEN || process.env.GITHUB_TOKEN || "").trim();
}

export function syncRepo() {
  return (process.env.TAVERN_SYNC_GITHUB_REPO || process.env.GITHUB_REPOSITORY || DEFAULT_REPO).trim();
}

export function syncBranch() {
  return (process.env.TAVERN_SYNC_GITHUB_BRANCH || DEFAULT_BRANCH).trim();
}

export function syncProvider(): SyncProvider {
  if (isSupabaseConfigured()) return "supabase";
  if (syncToken()) return "github";
  return "none";
}

export function isSupabaseConfigured() {
  return Boolean(supabaseUrl() && supabaseServiceRoleKey());
}

export function supabaseUrl() {
  return (process.env.TAVERN_SUPABASE_URL || process.env.SUPABASE_URL || "").trim().replace(/\/+$/g, "");
}

export function supabaseRestBaseUrl() {
  return `${supabaseUrl()}/rest/v1`;
}

function supabaseServiceRoleKey() {
  return supabaseBackendKey();
}

export function supabaseTable() {
  return (process.env.TAVERN_SUPABASE_SYNC_TABLE || DEFAULT_SUPABASE_TABLE).trim();
}
