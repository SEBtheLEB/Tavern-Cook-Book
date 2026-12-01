import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import type { IncomingHttpHeaders } from "node:http";
import { createSessionCookie } from "../server/authSession.js";
import { handleSyncRequest, sameInstant, syncAccessRequirement } from "../server/syncBackend.js";
import { invalidateTeamAccessCache, NOT_A_MEMBER_ERROR } from "../server/teamAccess.js";
import {
  ANONYMOUS,
  EDITOR,
  FREELANCER,
  installFetchGuard,
  jsonResponse,
  MAIN_ADMIN,
  SECOND_ADMIN,
  signedIn,
  STRANGER,
  teamSettingsPayload,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

// The backend talks to Supabase through fetch. These tests answer that fetch from a table
// held in memory, so the real request handling, role resolution and storage code all run.
const SUPABASE = "https://supabase.test";
const TABLE_URL = `${SUPABASE}/rest/v1/tavern_sync_documents`;
interface Row { scope: string; document_key: string; updated_at: string; updated_by: string; payload: unknown }
let rows = new Map<string, Row>();
let writes = 0;
let guard: ReturnType<typeof installFetchGuard>;
const savedEnv = { ...process.env };

before(() => {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("TAVERN_SUPABASE_") || key.startsWith("SUPABASE_") || key.includes("GITHUB_TOKEN")) delete process.env[key];
  }
  process.env.TAVERN_SUPABASE_URL = SUPABASE;
  process.env.SUPABASE_SECRET_KEY = "sb_secret_test-fixture";
  useTestSessionSecret();

  guard = installFetchGuard((url, init) => {
    if (!url.startsWith(TABLE_URL)) return undefined;
    const params = new URL(url).searchParams;
    if (!init?.method || init.method === "GET") {
      const key = `${(params.get("scope") || "").replace("eq.", "")}/${(params.get("document_key") || "").replace("eq.", "")}`;
      const row = rows.get(key);
      return jsonResponse(200, row ? [row] : []);
    }
    if (init.method === "POST") {
      const [row] = JSON.parse(String(init.body)) as Row[];
      rows.set(`${row.scope}/${row.document_key}`, row);
      writes += 1;
      return jsonResponse(201, [row]);
    }
    return undefined;
  });
});

after(() => {
  guard.restore();
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});

beforeEach(() => {
  rows = new Map();
  writes = 0;
  invalidateTeamAccessCache();
  seed("settings", "team", teamSettingsPayload(), "2026-11-01T10:00:00.000Z");
  seed("published", "team", { database: { entries: [{ id: "a", updatedAt: "2026-11-01T10:00:00.000Z" }] } }, "2026-11-20T08:30:00.123Z");
});

function seed(scope: string, key: string, payload: unknown, updatedAt: string) {
  rows.set(`${scope}/${key}`, { scope, document_key: key, updated_at: updatedAt, updated_by: MAIN_ADMIN, payload });
}

const get = (scope: string, headers: IncomingHttpHeaders, email = "") => handleSyncRequest({
  method: "GET",
  url: `/api/sync?scope=${scope}${email ? `&email=${encodeURIComponent(email)}` : ""}`,
  headers,
  body: {}
});
const post = (scope: string, headers: IncomingHttpHeaders, body: Record<string, unknown> = { payload: { database: { entries: [] } } }) => handleSyncRequest({
  method: "POST",
  url: `/api/sync?scope=${scope}`,
  headers,
  body
});
const errorOf = (result: { body: unknown }) => String((result.body as { error?: string }).error || "");

const EVERYONE: Array<[string, IncomingHttpHeaders]> = [
  ["anonymous", ANONYMOUS],
  ["stranger", signedIn(STRANGER)],
  ["viewer", signedIn(VIEWER)],
  ["freelancer", signedIn(FREELANCER)],
  ["editor", signedIn(EDITOR)],
  ["admin", signedIn(SECOND_ADMIN)],
  ["main admin", signedIn(MAIN_ADMIN)]
];
async function statuses(run: (headers: IncomingHttpHeaders) => Promise<{ status: number }>) {
  const result: Record<string, number> = {};
  for (const [name, headers] of EVERYONE) {
    invalidateTeamAccessCache();
    result[name] = (await run(headers)).status;
  }
  return result;
}

test("what each sync document needs", () => {
  assert.equal(syncAccessRequirement("published", "GET"), "member");
  assert.equal(syncAccessRequirement("published", "POST"), "edit");
  assert.equal(syncAccessRequirement("settings", "GET"), "member");
  assert.equal(syncAccessRequirement("settings", "POST"), "admin");
  assert.equal(syncAccessRequirement("user", "GET"), "member");
  assert.equal(syncAccessRequirement("user", "POST"), "member");
});

test("health stays public", async () => {
  const result = await get("health", ANONYMOUS);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true, configured: true, provider: "supabase", repo: undefined, branch: undefined, table: "tavern_sync_documents" });
});

test("reading the published Cook Book takes a team member: no anonymous read", async () => {
  assert.deepEqual(await statuses((headers) => get("published", headers)), {
    anonymous: 401, stranger: 403, viewer: 200, freelancer: 200, editor: 200, admin: 200, "main admin": 200
  });
  const refused = await get("published", ANONYMOUS);
  assert.equal((refused.body as { envelope?: unknown }).envelope, undefined, "nothing of the document leaks");
  // The email in the query string used to stand in for a sign-in. It no longer does.
  assert.equal((await get("published", ANONYMOUS, MAIN_ADMIN)).status, 401);
});

test("publishing takes a role that may edit", async () => {
  assert.deepEqual(await statuses((headers) => post("published", headers)), {
    anonymous: 401, stranger: 403, viewer: 403, freelancer: 200, editor: 200, admin: 200, "main admin": 200
  });
});

test("a refused publish writes nothing", async () => {
  const beforeRow = JSON.stringify(rows.get("published/team"));
  for (const headers of [ANONYMOUS, signedIn(STRANGER), signedIn(VIEWER)]) {
    await post("published", headers, { payload: { database: { entries: [{ id: "hacked" }] } }, email: MAIN_ADMIN });
  }
  assert.equal(writes, 0);
  assert.equal(JSON.stringify(rows.get("published/team")), beforeRow);
});

test("a signed-in non-member gets a clear 403", async () => {
  const result = await get("published", signedIn(STRANGER));
  assert.equal(result.status, 403);
  assert.equal(errorOf(result), NOT_A_MEMBER_ERROR);
  assert.match(errorOf(await post("published", signedIn(VIEWER))), /view only/);
});

test("team settings: members read, only admins save", async () => {
  assert.deepEqual(await statuses((headers) => get("settings", headers)), {
    anonymous: 401, stranger: 403, viewer: 200, freelancer: 200, editor: 200, admin: 200, "main admin": 200
  });
  assert.deepEqual(await statuses((headers) => post("settings", headers, { payload: teamSettingsPayload() })), {
    anonymous: 401, stranger: 403, viewer: 403, freelancer: 403, editor: 403, admin: 200, "main admin": 200
  });
  assert.equal(errorOf(await post("settings", signedIn(EDITOR), { payload: {} })), "Only the STL Productionz admin can save team settings.");
});

test("an editor cannot make themselves an admin by saving settings", async () => {
  const result = await post("settings", signedIn(EDITOR), { payload: { accessUsers: [{ email: EDITOR, role: "admin" }] } });
  assert.equal(result.status, 403);
  invalidateTeamAccessCache();
  assert.equal((await post("settings", signedIn(EDITOR), { payload: {} })).status, 403);
});

test("the main admin can save settings even when the settings document names them something else", async () => {
  seed("settings", "team", { accessUsers: [{ email: MAIN_ADMIN, role: "viewer" }] }, "2026-11-02T10:00:00.000Z");
  assert.equal((await post("settings", signedIn(MAIN_ADMIN), { payload: teamSettingsPayload() })).status, 200);
});

test("saving settings through the backend takes effect at once", async () => {
  const newcomer = "newcomer@team.test";
  assert.equal((await get("published", signedIn(newcomer))).status, 403);
  const settings = teamSettingsPayload();
  settings.accessUsers.push({ email: newcomer, role: "viewer", label: "" });
  assert.equal((await post("settings", signedIn(SECOND_ADMIN), { payload: settings })).status, 200);
  // No 30 second wait: the save invalidated the cached team list.
  assert.equal((await get("published", signedIn(newcomer))).status, 200);
});

test("the team list is read once and cached between requests", async () => {
  const settingsReads = () => guard.calls.filter((url) => url.includes("scope=eq.settings")).length;
  const start = settingsReads();
  await get("published", signedIn(EDITOR));
  await get("published", signedIn(VIEWER));
  await post("published", signedIn(FREELANCER));
  assert.equal(settingsReads() - start, 1);
});

test("a personal draft is only for its owner, and only for team members", async () => {
  const body = (email: string) => ({ email, payload: { database: { entries: [] } } });
  assert.equal((await post("user", signedIn(EDITOR), body(EDITOR))).status, 200);
  assert.equal((await get("user", signedIn(EDITOR), EDITOR)).status, 200);
  assert.equal((await get("user", signedIn(EDITOR))).status, 200, "defaults to the signed-in email");
  assert.equal((await get("user", signedIn(VIEWER), VIEWER)).status, 200);

  assert.equal((await get("user", signedIn(VIEWER), EDITOR)).status, 403);
  assert.equal((await post("user", signedIn(VIEWER), body(EDITOR))).status, 403);
  assert.equal((await get("user", signedIn(SECOND_ADMIN), EDITOR)).status, 403, "not even an admin reads another draft");
  assert.equal((await get("user", signedIn(STRANGER), STRANGER)).status, 403);
  assert.equal((await post("user", signedIn(STRANGER), body(STRANGER))).status, 403);
  assert.equal((await get("user", ANONYMOUS, EDITOR)).status, 401);
  assert.equal((await post("user", ANONYMOUS, body(EDITOR))).status, 401);
});

test("the browser cookie carries the same identity as a token", async () => {
  const cookie = { cookie: createSessionCookie(VIEWER).split(";")[0] };
  assert.equal((await get("published", cookie)).status, 200);
  assert.equal((await post("published", cookie)).status, 403);
});

test("other methods and unknown scopes are refused", async () => {
  assert.equal((await handleSyncRequest({ method: "DELETE", url: "/api/sync?scope=published", headers: signedIn(MAIN_ADMIN) })).status, 405);
  assert.equal((await get("everything", signedIn(MAIN_ADMIN))).status, 400);
});

test("ifUpdatedAt: a stale publish is answered 409 with the current copy and writes nothing", async () => {
  const current = rows.get("published/team") as Row;
  const result = await post("published", signedIn(EDITOR), {
    payload: { database: { entries: [{ id: "mine" }] } },
    ifUpdatedAt: "2026-11-19T00:00:00.000Z"
  });
  assert.equal(result.status, 409);
  const body = result.body as { error: string; envelope: { updatedAt: string; updatedBy: string; payload: unknown } };
  assert.match(body.error, /changed since you loaded it/);
  assert.deepEqual(body.envelope, { updatedAt: current.updated_at, updatedBy: current.updated_by, payload: current.payload });
  assert.equal(writes, 0);
  assert.deepEqual(rows.get("published/team"), current);
});

test("ifUpdatedAt: a matching publish goes through, however the timestamp is written", async () => {
  // Supabase answers timestamps as +00:00; the browser may hold the same moment written with Z.
  for (const same of ["2026-11-20T08:30:00.123Z", "2026-11-20T08:30:00.123+00:00", "2026-11-20T09:30:00.123+01:00"]) {
    seed("published", "team", { database: { entries: [] } }, "2026-11-20T08:30:00.123+00:00");
    const result = await post("published", signedIn(EDITOR), { payload: { database: { entries: [{ id: "x" }] } }, ifUpdatedAt: same });
    assert.equal(result.status, 200, same);
  }
  assert.equal(writes, 3);
  assert.equal(sameInstant("2026-11-20T08:30:00.123Z", "2026-11-20T08:30:00.124Z"), false);
  assert.equal(sameInstant("", ""), true);
  assert.equal(sameInstant("not a date", "2026-11-20T08:30:00.123Z"), false);
});

test("ifUpdatedAt is optional: without it a publish behaves as before", async () => {
  const result = await post("published", signedIn(EDITOR), { payload: { database: { entries: [{ id: "y" }] } } });
  assert.equal(result.status, 200);
  assert.equal(writes, 1);
  assert.equal((result.body as { envelope: { updatedBy: string } }).envelope.updatedBy, EDITOR);
});

test("ifUpdatedAt against a Cook Book that does not exist yet", async () => {
  rows.delete("published/team");
  const stale = await post("published", signedIn(EDITOR), { payload: { database: { entries: [] } }, ifUpdatedAt: "2026-11-19T00:00:00.000Z" });
  assert.equal(stale.status, 409);
  assert.equal((stale.body as { envelope: unknown }).envelope, null);
  const first = await post("published", signedIn(EDITOR), { payload: { database: { entries: [] } }, ifUpdatedAt: "" });
  assert.equal(first.status, 200);
});

test("the precondition does not let a viewer probe or publish", async () => {
  const result = await post("published", signedIn(VIEWER), { payload: {}, ifUpdatedAt: "2026-11-19T00:00:00.000Z" });
  assert.equal(result.status, 403);
  assert.equal((result.body as { envelope?: unknown }).envelope, undefined);
});
