import {
  ChangeStoreUnavailableError,
  type AccountLink,
  type ChangeCatalogue,
  type ChangeDocumentCollection,
  type ChangeRequest,
  type ChangeState,
  type ChangeStore,
  type RevisedDocument,
  type StoredBlob
} from "./changeRequests.js";
import { supabaseBackendHeaders } from "./supabaseCredentials.js";
import { supabaseRestBaseUrl, supabaseTable } from "./syncStore.js";

export const CHANGE_REQUESTS_TABLE = "tavern_change_requests";
export const CHANGE_BLOBS_TABLE = "tavern_change_blobs";
export const CHANGE_CATALOGUES_TABLE = "tavern_change_catalogues";
export const ACCOUNT_LINKS_TABLE = "tavern_account_links";
/**
 * Art requests and Workshop's library pictures are JSON documents in the Cook Book's existing
 * sync table (scope `settings`, key `<collection>:<project>:<id>`), so they need no new table.
 * The settings readers only ever read the key `team`.
 */
export const DOCUMENT_SCOPE = "settings";

export function documentKey(collection: ChangeDocumentCollection, project: string, id: string) {
  return `${collection}:${project}:${id}`;
}

export interface SupabaseChangeStoreOptions {
  /** `https://<project>.supabase.co/rest/v1`. Defaults to the backend's configured project. */
  restBaseUrl?: () => string;
  headers?: () => Record<string, string>;
  fetch?: typeof fetch;
  /** The sync table that holds art requests and library pictures. Defaults to the backend's configured one. */
  documentsTable?: () => string;
}

/**
 * The change store on Supabase, through PostgREST with the backend's own credentials
 * (the tables refuse the public keys). Created by
 * `supabase/migrations/20261201000000_tavern_change_requests.sql`.
 *
 * - A request is one row; the whole request lives in `document`, with the columns the
 *   queries need copied next to it.
 * - A state change is a conditional update (`id = … and revision = …`). No row back means
 *   someone else changed the request first.
 * - Proposed files are stored as base64 text in a table: they are small icons, and one row
 *   per file keeps the write atomic.
 * - A missing table is reported as `ChangeStoreUnavailableError`, which the API turns into
 *   "Game changes are not set up yet."
 */
export function createSupabaseChangeStore(options: SupabaseChangeStoreOptions = {}): ChangeStore {
  const restBaseUrl = options.restBaseUrl || supabaseRestBaseUrl;
  const headers = options.headers || (() => supabaseBackendHeaders(true));
  const fetchImpl = options.fetch || ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const documentsTable = options.documentsTable || supabaseTable;

  const call = async (
    table: string,
    query: Record<string, string>,
    init: { method?: string; prefer?: string; body?: unknown } = {}
  ): Promise<unknown> => {
    const params = new URLSearchParams(query);
    const requestHeaders: Record<string, string> = { ...headers() };
    if (init.body !== undefined) requestHeaders["Content-Type"] = "application/json";
    if (init.prefer) requestHeaders.Prefer = init.prefer;
    const response = await fetchImpl(`${restBaseUrl()}/${encodeURIComponent(table)}?${params.toString()}`, {
      method: init.method || "GET",
      headers: requestHeaders,
      body: init.body === undefined ? undefined : JSON.stringify(init.body)
    });
    const textBody = await response.text();
    let payload: unknown = null;
    try {
      payload = textBody ? JSON.parse(textBody) : null;
    } catch {
      payload = null;
    }
    if (!response.ok) {
      if (isMissingTable(response.status, payload)) throw new ChangeStoreUnavailableError();
      const details = payload && typeof payload === "object" ? payload as { message?: string; code?: string } : {};
      throw new Error(`Supabase ${table} request failed (${response.status}${details.code ? ` ${details.code}` : ""}): ${details.message || "no details"}`);
    }
    return payload;
  };

  const rows = <T>(payload: unknown): T[] => (Array.isArray(payload) ? payload as T[] : []);

  const hasBlobs = async (project: string, sha256s: string[]) => {
    const present: string[] = [];
    for (let start = 0; start < sha256s.length; start += 50) {
      const chunk = sha256s.slice(start, start + 50);
      const found = rows<{ sha256?: string }>(await call(CHANGE_BLOBS_TABLE, {
        project: `eq.${project}`,
        sha256: `in.(${chunk.join(",")})`,
        select: "sha256"
      }));
      found.forEach((row) => {
        if (row.sha256) present.push(row.sha256);
      });
    }
    return present;
  };

  return {
    async getRequest(project, id) {
      const found = rows<{ document?: ChangeRequest }>(await call(CHANGE_REQUESTS_TABLE, {
        project: `eq.${project}`,
        id: `eq.${id}`,
        select: "document",
        limit: "1"
      }));
      return found[0]?.document || null;
    },

    async listRequests(project, options: { states?: ChangeState[]; limit: number }) {
      const query: Record<string, string> = {
        project: `eq.${project}`,
        select: "document",
        order: "created_at.desc,id.desc",
        limit: String(options.limit)
      };
      if (options.states && options.states.length) query.state = `in.(${options.states.join(",")})`;
      return rows<{ document?: ChangeRequest }>(await call(CHANGE_REQUESTS_TABLE, query))
        .flatMap((row) => (row.document ? [row.document] : []));
    },

    async insertRequest(request) {
      await call(CHANGE_REQUESTS_TABLE, {}, {
        method: "POST",
        prefer: "return=minimal",
        body: [requestRow(request)]
      });
    },

    async updateRequest(request, expectedRevision) {
      const updated = rows<{ id?: string }>(await call(CHANGE_REQUESTS_TABLE, {
        id: `eq.${request.id}`,
        project: `eq.${request.project}`,
        revision: `eq.${expectedRevision}`,
        select: "id"
      }, {
        method: "PATCH",
        prefer: "return=representation",
        body: {
          state: request.state,
          revision: request.revision,
          updated_at: request.updatedAt,
          document: request
        }
      }));
      // An empty answer means no row had that revision any more.
      return updated.length > 0;
    },

    hasBlobs,

    async putBlob(project, blob) {
      const existed = (await hasBlobs(project, [blob.sha256])).length > 0;
      if (existed) return { existed: true };
      await call(CHANGE_BLOBS_TABLE, { on_conflict: "project,sha256" }, {
        method: "POST",
        prefer: "resolution=ignore-duplicates,return=minimal",
        body: [{
          project,
          sha256: blob.sha256,
          media_type: blob.mediaType,
          bytes: blob.data.length,
          base64: blob.data.toString("base64"),
          created_by: blob.createdBy
        }]
      });
      return { existed: false };
    },

    async getBlob(project, sha256): Promise<StoredBlob | null> {
      const found = rows<{ media_type?: string; base64?: string }>(await call(CHANGE_BLOBS_TABLE, {
        project: `eq.${project}`,
        sha256: `eq.${sha256}`,
        select: "media_type,base64",
        limit: "1"
      }));
      const row = found[0];
      if (!row || typeof row.base64 !== "string") return null;
      return {
        mediaType: String(row.media_type || "application/octet-stream"),
        data: Buffer.from(row.base64, "base64")
      };
    },

    async getCatalogue(project) {
      const found = rows<{ document?: ChangeCatalogue }>(await call(CHANGE_CATALOGUES_TABLE, {
        project: `eq.${project}`,
        select: "document",
        limit: "1"
      }));
      return found[0]?.document || null;
    },

    async putCatalogue(project, catalogue) {
      await call(CHANGE_CATALOGUES_TABLE, { on_conflict: "project" }, {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: [{
          project,
          published_at: catalogue.publishedAt,
          published_by: catalogue.publishedBy.email,
          document: catalogue
        }]
      });
    },

    async getAccountLink(accountId) {
      const found = rows<{ account_id?: string; email?: string; name?: string; linked_at?: string }>(await call(ACCOUNT_LINKS_TABLE, {
        account_id: `eq.${accountId}`,
        select: "account_id,email,name,linked_at",
        limit: "1"
      }));
      const row = found[0];
      if (!row || !row.account_id) return null;
      return {
        accountId: row.account_id,
        email: String(row.email || ""),
        name: String(row.name || ""),
        linkedAt: String(row.linked_at || "")
      };
    },

    async putAccountLink(link: AccountLink) {
      await call(ACCOUNT_LINKS_TABLE, { on_conflict: "account_id" }, {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=minimal",
        body: [{
          account_id: link.accountId,
          email: link.email,
          name: link.name,
          linked_at: link.linkedAt
        }]
      });
    },

    async deleteAccountLink(accountId: string) {
      const removed = rows<{ account_id?: string }>(await call(ACCOUNT_LINKS_TABLE, { account_id: `eq.${accountId}`, select: "account_id" }, {
        method: "DELETE",
        prefer: "return=representation"
      }));
      return removed.length > 0;
    },

    async listDocuments<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, limit: number) {
      return rows<{ payload?: T }>(await call(documentsTable(), {
        scope: `eq.${DOCUMENT_SCOPE}`,
        document_key: `like.${documentKey(collection, project, "*")}`,
        select: "payload",
        order: "updated_at.desc,document_key.desc",
        limit: String(limit)
      })).flatMap((row) => (row.payload && typeof row.payload === "object" ? [row.payload] : []));
    },

    async getDocument<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, id: string) {
      const found = rows<{ payload?: T }>(await call(documentsTable(), {
        scope: `eq.${DOCUMENT_SCOPE}`,
        document_key: `eq.${documentKey(collection, project, id)}`,
        select: "payload",
        limit: "1"
      }));
      return found[0]?.payload || null;
    },

    async putDocument(project: string, collection: ChangeDocumentCollection, document: RevisedDocument, expectedRevision: number | null) {
      const key = documentKey(collection, project, document.id);
      const row = { updated_at: document.updatedAt, updated_by: "workshop-changes", payload: document };
      if (expectedRevision === null) {
        // Insert, or nothing when the key is taken: an empty answer means someone else made it first.
        const made = rows<{ document_key?: string }>(await call(documentsTable(), { on_conflict: "scope,document_key", select: "document_key" }, {
          method: "POST",
          prefer: "resolution=ignore-duplicates,return=representation",
          body: [{ scope: DOCUMENT_SCOPE, document_key: key, ...row }]
        }));
        return made.length > 0;
      }
      // Conditional on the revision inside the stored document.
      const updated = rows<{ document_key?: string }>(await call(documentsTable(), {
        scope: `eq.${DOCUMENT_SCOPE}`,
        document_key: `eq.${key}`,
        "payload->>revision": `eq.${expectedRevision}`,
        select: "document_key"
      }, {
        method: "PATCH",
        prefer: "return=representation",
        body: row
      }));
      return updated.length > 0;
    }
  };
}

function requestRow(request: ChangeRequest) {
  return {
    id: request.id,
    project: request.project,
    state: request.state,
    revision: request.revision,
    author_email: request.author.email,
    created_at: request.createdAt,
    updated_at: request.updatedAt,
    document: request
  };
}

/** PostgREST's answers for a table that has not been created (or is not in its schema cache yet). */
export function isMissingTable(status: number, payload: unknown): boolean {
  const details = payload && typeof payload === "object" ? payload as { code?: unknown; message?: unknown } : {};
  const code = typeof details.code === "string" ? details.code : "";
  const message = typeof details.message === "string" ? details.message.toLowerCase() : "";
  if (code === "PGRST205" || code === "42P01") return true;
  if (message.includes("does not exist") && message.includes("relation")) return true;
  if (message.includes("could not find the table")) return true;
  return status === 404;
}
