import { test, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";
import {
  findAccountLink,
  handleChangesRequest,
  NOT_SET_UP_ERROR,
  removeAccountLink,
  saveAccountLink,
  sha256Hex,
  type ChangeStore
} from "../server/changeRequests.js";
import { createSupabaseChangeStore, isMissingTable } from "../server/changeStoreSupabase.js";
import { EDITOR, fixedAuthorizer, jsonResponse, MAIN_ADMIN, SECOND_ADMIN, signedIn, useTestSessionSecret, VIEWER } from "./support/team.ts";

// A small stand-in for PostgREST: tables in memory, the filters the store uses (eq, in),
// insert with on_conflict, and conditional PATCH. No network is involved.
const REST = "https://supabase.test/rest/v1";
const PRIMARY_KEYS: Record<string, string[]> = {
  tavern_change_requests: ["id"],
  tavern_change_blobs: ["project", "sha256"],
  tavern_change_catalogues: ["project"],
  tavern_account_links: ["account_id"]
};
type Row = Record<string, unknown>;
let tables: Record<string, Row[]> = {};
let missingTables = false;
let requests: Array<{ method: string; url: string; prefer: string }> = [];
/** Runs just before a PATCH is applied, to play the part of another admin who got there first. */
let beforePatch: (() => void) | null = null;

const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  const table = decodeURIComponent(url.pathname.split("/").pop() || "");
  const method = init?.method || "GET";
  const headers = (init?.headers || {}) as Record<string, string>;
  requests.push({ method, url: url.toString(), prefer: headers.Prefer || "" });
  assert.equal(headers.apikey, "test-backend-key", "the backend's own credentials are sent");
  if (missingTables || !PRIMARY_KEYS[table]) {
    return jsonResponse(404, { code: "PGRST205", message: `Could not find the table 'public.${table}' in the schema cache` });
  }
  const rows = tables[table] || (tables[table] = []);
  const matches = (row: Row) => [...url.searchParams.entries()].every(([name, value]) => {
    if (["select", "order", "limit", "on_conflict"].includes(name)) return true;
    if (value.startsWith("eq.")) return String(row[name]) === value.slice(3);
    if (value.startsWith("in.(")) return value.slice(4, -1).split(",").includes(String(row[name]));
    throw new Error(`The fake does not know the filter ${name}=${value}`);
  });

  if (method === "GET") {
    let found = rows.filter(matches);
    if ((url.searchParams.get("order") || "").startsWith("created_at.desc")) {
      found = [...found].sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)));
    }
    const limit = Number(url.searchParams.get("limit") || 0);
    return jsonResponse(200, limit ? found.slice(0, limit) : found);
  }
  if (method === "POST") {
    const prefer = headers.Prefer || "";
    for (const row of JSON.parse(String(init?.body)) as Row[]) {
      const existing = rows.findIndex((candidate) => PRIMARY_KEYS[table].every((key) => candidate[key] === row[key]));
      if (existing < 0) rows.push(row);
      else if (prefer.includes("merge-duplicates")) rows[existing] = { ...rows[existing], ...row };
      else if (!prefer.includes("ignore-duplicates")) return jsonResponse(409, { code: "23505", message: "duplicate key value violates unique constraint" });
    }
    return new Response(null, { status: 201 });
  }
  if (method === "PATCH") {
    beforePatch?.();
    beforePatch = null;
    const patch = JSON.parse(String(init?.body)) as Row;
    const updated = rows.filter(matches);
    updated.forEach((row) => Object.assign(row, patch));
    return jsonResponse(200, updated.map((row) => ({ id: row.id })));
  }
  if (method === "DELETE") {
    const removed = rows.filter(matches);
    tables[table] = rows.filter((row) => !removed.includes(row));
    return jsonResponse(200, removed);
  }
  throw new Error(`The fake does not handle ${method}`);
}) as typeof fetch;

const PROJECT = "tales-of-the-tavern";
let store: ChangeStore;
let clock = 0;
const authorize = fixedAuthorizer();

before(() => useTestSessionSecret());
beforeEach(async () => {
  tables = {};
  missingTables = false;
  beforePatch = null;
  clock = Date.UTC(2026, 11, 1);
  store = createSupabaseChangeStore({ restBaseUrl: () => REST, headers: () => ({ apikey: "test-backend-key" }), fetch: fakeFetch });
  // The item list Workshop published: nothing can be proposed without one.
  await store.putCatalogue(PROJECT, {
    format: "stl.change-catalogue/1",
    project: PROJECT,
    publishedAt: "2026-11-30T08:00:00.000Z",
    publishedBy: { email: MAIN_ADMIN, name: "Sebastien / Main Admin" },
    targets: [
      { id: "item-text", kind: "json-fields", match: "Assets/Gameplay/TalesOfTheTavern/*.item.json", fields: ["name", "description"] },
      { id: "item-icons", kind: "file", match: "Assets/UI/icons/items/*.bin" }
    ],
    entries: []
  });
  requests = [];
});

const deps = () => ({ store, authorize, projects: [PROJECT], now: () => new Date(clock += 1000) });
const GET = (headers: IncomingHttpHeaders, query: Record<string, string>) => (
  handleChangesRequest({ method: "GET", url: `/api/changes?${new URLSearchParams(query).toString()}`, headers, body: {} }, deps()) as Promise<{ status: number; body: any; raw?: Buffer }>
);
const POST = (headers: IncomingHttpHeaders, body: Record<string, unknown>) => (
  handleChangesRequest({ method: "POST", url: "/api/changes", headers, body: { project: PROJECT, ...body } }, deps()) as Promise<{ status: number; body: any }>
);
const textChange = (name: string) => ({
  kind: "json-fields", target: "item-text", path: "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json", set: { name }, base: {}
});
const propose = (headers: IncomingHttpHeaders, changes: unknown[]) => POST(headers, { action: "propose", request: { title: "A change", changes } });

test("the lifecycle runs on the Supabase store", async () => {
  const data = Buffer.from("icon bytes");
  const sha256 = sha256Hex(data);
  const put = await POST(signedIn(EDITOR), { action: "blob.put", sha256, mediaType: "application/octet-stream", base64: data.toString("base64") });
  assert.deepEqual(put.body, { ok: true, sha256, bytes: data.length, existed: false });
  assert.equal((await POST(signedIn(EDITOR), { action: "blob.put", sha256, mediaType: "application/octet-stream", base64: data.toString("base64") })).body.existed, true);
  assert.equal(tables.tavern_change_blobs.length, 1);
  assert.equal(tables.tavern_change_blobs[0].base64, data.toString("base64"), "stored as base64 text");
  assert.deepEqual((await POST(signedIn(VIEWER), { action: "blob.has", sha256: [sha256, "1".repeat(64)] })).body.missing, ["1".repeat(64)]);
  const blob = await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256 });
  assert.ok(blob.raw && blob.raw.equals(data));

  const first = (await propose(signedIn(EDITOR), [
    textChange("One"),
    { kind: "file", target: "item-icons", path: "Assets/UI/icons/items/A.bin", sha256, bytes: data.length, mediaType: "application/octet-stream", baseSha256: null }
  ])).body.request;
  const second = await propose(signedIn(EDITOR), [textChange("Two")]);
  assert.deepEqual(second.body.superseded, [first.id]);

  const row = tables.tavern_change_requests.find((candidate) => candidate.id === first.id) as Row;
  assert.equal(row.state, "superseded");
  assert.equal(row.revision, 2);
  assert.equal(row.project, PROJECT);
  assert.equal(row.author_email, EDITOR);
  assert.equal((row.document as { state: string }).state, "superseded", "the columns and the document move together");

  const id = second.body.request.id;
  assert.equal((await POST(signedIn(MAIN_ADMIN), { action: "decide", id, decision: "accept", ifRevision: 1 })).body.request.state, "accepted");
  assert.equal((await POST(signedIn(MAIN_ADMIN), { action: "applied", id, result: "applied", ifRevision: 2 })).body.request.state, "applied");

  const listed = await GET(signedIn(VIEWER), { action: "list", project: PROJECT, state: "applied,superseded" });
  assert.deepEqual(listed.body.requests.map((request: { id: string }) => request.id), [id, first.id]);
  assert.equal((await GET(signedIn(VIEWER), { action: "get", project: PROJECT, id })).body.request.revision, 3);
});

test("a state change is a conditional update on the revision", async () => {
  const id = (await propose(signedIn(EDITOR), [textChange("One")])).body.request.id;
  requests = [];
  await POST(signedIn(MAIN_ADMIN), { action: "decide", id, decision: "accept" });
  const patch = requests.find((request) => request.method === "PATCH");
  assert.ok(patch);
  const params = new URL(patch.url).searchParams;
  assert.equal(params.get("id"), `eq.${id}`);
  assert.equal(params.get("revision"), "eq.1");
  assert.match(patch.prefer, /return=representation/);
});

test("when someone else changes the request first, the update finds no row and the caller gets 409", async () => {
  const id = (await propose(signedIn(EDITOR), [textChange("One")])).body.request.id;
  // Between this caller's read and write, another admin declines the request.
  beforePatch = () => {
    const row = tables.tavern_change_requests.find((candidate) => candidate.id === id) as Row;
    row.revision = 2;
    row.state = "declined";
    row.document = { ...(row.document as object), revision: 2, state: "declined" };
  };
  const answer = await POST(signedIn(SECOND_ADMIN), { action: "decide", id, decision: "accept", ifRevision: 1 });
  assert.equal(answer.status, 409);
  assert.equal(answer.body.ok, false);
  assert.equal(answer.body.request.state, "declined", "the current version comes back");
  assert.equal(answer.body.request.revision, 2);
  assert.equal((tables.tavern_change_requests[0].document as { state: string }).state, "declined", "the other admin's decision stands");
});

test("catalogue and account links use their own tables", async () => {
  const targets = [{ id: "item-text", kind: "json-fields", match: "Assets/Gameplay/TalesOfTheTavern/*.item.json", fields: ["name"] }];
  await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets, entries: [] } });
  await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets, entries: [{ kind: "item", id: "sickle" }] } });
  assert.equal(tables.tavern_change_catalogues.length, 1, "one row per project");
  assert.equal(tables.tavern_change_catalogues[0].published_by, MAIN_ADMIN);
  assert.equal((await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).body.catalogue.entries.length, 1);

  assert.equal(await findAccountLink(store, "acct-1"), null);
  const link = await saveAccountLink(store, { accountId: "acct-1", email: EDITOR, name: "Edie" }, new Date("2026-12-01T09:00:00.000Z"));
  assert.deepEqual(await findAccountLink(store, "acct-1"), link);
  assert.deepEqual(tables.tavern_account_links, [{ account_id: "acct-1", email: EDITOR, name: "Edie", linked_at: "2026-12-01T09:00:00.000Z" }]);

  // Removing a link deletes exactly that row and says whether there was one.
  await saveAccountLink(store, { accountId: "acct-2", email: VIEWER, name: "Vic" }, new Date("2026-12-01T10:00:00.000Z"));
  assert.equal(await removeAccountLink(store, "acct-1"), true);
  assert.deepEqual(tables.tavern_account_links.map((row) => row.account_id), ["acct-2"]);
  assert.equal(await removeAccountLink(store, "acct-1"), false);
  const removal = requests.filter((request) => request.method === "DELETE");
  assert.equal(removal.length, 2);
  assert.match(removal[0].url, /tavern_account_links\?account_id=eq\.acct-1/);
  assert.equal(removal[0].prefer, "return=representation");
});

test("before the migration is applied, every store call is answered 503 instead of crashing", async () => {
  missingTables = true;
  const answers = [
    await GET(signedIn(EDITOR), { action: "list", project: PROJECT }),
    await GET(signedIn(EDITOR), { action: "catalogue", project: PROJECT }),
    await GET(signedIn(EDITOR), { action: "blob", project: PROJECT, sha256: "0".repeat(64) }),
    await POST(signedIn(EDITOR), { action: "blob.has", sha256: ["0".repeat(64)] }),
    await propose(signedIn(EDITOR), [textChange("One")]),
    await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets: [], entries: [] } })
  ];
  for (const answer of answers) {
    assert.equal(answer.status, 503);
    assert.deepEqual(answer.body, { ok: false, error: NOT_SET_UP_ERROR });
  }
  assert.equal((await GET(signedIn(EDITOR), { action: "info" })).status, 200, "info needs no table");
});

test("recognising PostgREST's missing-table answers", () => {
  assert.equal(isMissingTable(404, { code: "PGRST205", message: "Could not find the table 'public.tavern_change_requests' in the schema cache" }), true);
  assert.equal(isMissingTable(404, { code: "42P01", message: 'relation "public.tavern_change_requests" does not exist' }), true);
  assert.equal(isMissingTable(400, { code: "42P01", message: 'relation "tavern.tavern_change_blobs" does not exist' }), true);
  assert.equal(isMissingTable(404, null), true);
  assert.equal(isMissingTable(401, { message: "Invalid API key" }), false);
  assert.equal(isMissingTable(409, { code: "23505", message: "duplicate key value" }), false);
  assert.equal(isMissingTable(500, { message: "column \"x\" does not exist" }), false);
});
