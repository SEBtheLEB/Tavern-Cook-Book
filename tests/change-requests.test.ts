import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import os from "node:os";
import path from "node:path";
import {
  changeKeys,
  configuredChangeProjects,
  findAccountLink,
  globToRegExp,
  handleChangesRequest,
  matchesGlob,
  nextChangeState,
  NOT_SET_UP_ERROR,
  projectPathProblem,
  readPngSize,
  removeAccountLink,
  saveAccountLink,
  sha256Hex,
  type ChangeRequest,
  type ChangeState,
  type ChangeStore
} from "../server/changeRequests.js";
import { changeStoreChoice } from "../server/changesBackend.js";
import { createFileChangeStore } from "../server/changeStoreFile.js";
import {
  ANONYMOUS,
  EDITOR,
  fixedAuthorizer,
  FREELANCER,
  installFetchGuard,
  MAIN_ADMIN,
  OTHER_EDITOR,
  SECOND_ADMIN,
  signedIn,
  STRANGER,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

const PROJECT = "tales-of-the-tavern";
const ICON_PATH = "Assets/UI/icons/items/MakeshiftSickle.png";
const ITEM_PATH = "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json";
const TARGETS = [
  { id: "item-icons", kind: "file", match: "Assets/UI/icons/items/*.png", mediaType: "image/png", maxBytes: 2097152, image: { maxWidth: 512, maxHeight: 512 } },
  { id: "item-text", kind: "json-fields", match: "Assets/Gameplay/TalesOfTheTavern/*.item.json", fields: ["name", "description"] },
  { id: "any-art", kind: "file", match: "Assets/Art/**/*.png", mediaType: "image/png" }
];

let directory = "";
let store: ChangeStore;
let clock = 0;
let guard: ReturnType<typeof installFetchGuard>;
const authorize = fixedAuthorizer();

before(async () => {
  useTestSessionSecret();
  guard = installFetchGuard();
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "tavern-changes-test-"));
});
after(async () => {
  guard.restore();
  await fs.rm(directory, { recursive: true, force: true });
});
beforeEach(async () => {
  // A fresh, empty store for every test.
  store = createFileChangeStore(await fs.mkdtemp(path.join(directory, "store-")));
  clock = Date.UTC(2026, 11, 1, 12, 0, 0);
});

interface Answer { status: number; body: any; raw?: Buffer; headers?: Record<string, string> }
const deps = (overrides: Record<string, unknown> = {}) => ({
  store,
  authorize,
  projects: [PROJECT],
  // Each call is one second later than the last, so "newest first" is unambiguous.
  now: () => new Date(clock += 1000),
  ...overrides
});
async function GET(headers: IncomingHttpHeaders, query: Record<string, string>, overrides = {}): Promise<Answer> {
  const url = `/api/changes?${new URLSearchParams(query).toString()}`;
  return await handleChangesRequest({ method: "GET", url, headers, body: {} }, deps(overrides)) as Answer;
}
async function POST(headers: IncomingHttpHeaders, body: Record<string, unknown>, overrides = {}): Promise<Answer> {
  return await handleChangesRequest({ method: "POST", url: "/api/changes", headers, body: { project: PROJECT, ...body } }, deps(overrides)) as Answer;
}

/** A PNG header with the given size, padded so different seeds give different files. */
function png(width = 256, height = 256, seed = 1): Buffer {
  const header = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "latin1");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  header.writeUInt8(8, 24);
  header.writeUInt8(6, 25);
  return Buffer.concat([header, Buffer.from(`pixels-${seed}`)]);
}
async function upload(headers: IncomingHttpHeaders, data: Buffer, mediaType = "image/png") {
  const sha256 = sha256Hex(data);
  const answer = await POST(headers, { action: "blob.put", sha256, mediaType, base64: data.toString("base64") });
  return { answer, sha256, bytes: data.length };
}
function fileChange(sha256: string, bytes: number, extra: Record<string, unknown> = {}) {
  return { kind: "file", target: "item-icons", path: ICON_PATH, sha256, bytes, mediaType: "image/png", baseSha256: null, ...extra };
}
const textChange = (extra: Record<string, unknown> = {}) => ({
  kind: "json-fields", target: "item-text", path: ITEM_PATH, set: { name: "Makeshift Sickle" }, base: { name: "Makeshift sickle" }, ...extra
});
async function propose(headers: IncomingHttpHeaders, changes: unknown[], extra: Record<string, unknown> = {}) {
  return POST(headers, {
    action: "propose",
    request: {
      title: "Makeshift Sickle icon",
      summary: "New icon from the Art Binder",
      origin: { kind: "entry", id: "entry-17", label: "Makeshift Sickle", field: "iconImage" },
      subject: { kind: "item", id: "makeshift_sickle" },
      changes,
      ...extra
    }
  });
}
/** Uploads a new icon and proposes it. */
async function proposeIcon(headers: IncomingHttpHeaders, seed: number, pathName = ICON_PATH): Promise<ChangeRequest> {
  const { sha256, bytes } = await upload(headers, png(256, 256, seed));
  const answer = await propose(headers, [fileChange(sha256, bytes, { path: pathName })]);
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return answer.body.request;
}
const decide = (headers: IncomingHttpHeaders, id: string, decision: string, extra: Record<string, unknown> = {}) => (
  POST(headers, { action: "decide", id, decision, via: "workshop", ...extra })
);
const applied = (headers: IncomingHttpHeaders, id: string, result: string, extra: Record<string, unknown> = {}) => (
  POST(headers, { action: "applied", id, result, ...extra })
);
const fetchRequest = async (id: string): Promise<ChangeRequest> => (await GET(signedIn(VIEWER), { action: "get", project: PROJECT, id })).body.request;

// ---------------------------------------------------------------------------------------

test("info says who is asking and which projects this source takes", async () => {
  const answer = await GET(signedIn(EDITOR, "acct-77"), { action: "info" });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.body, {
    ok: true,
    format: "stl.change-source/1",
    source: { id: "tavern-cook-book", name: "The Tavern Cook Book" },
    user: { email: EDITOR, name: "Edie Editor", role: "editor", accountId: "acct-77" },
    projects: [PROJECT]
  });
});

test("every call needs a signed-in team member", async () => {
  const queries: Array<Record<string, string>> = [{ action: "info" }, { action: "list", project: PROJECT }, { action: "catalogue", project: PROJECT }];
  for (const query of queries) {
    assert.equal((await GET(ANONYMOUS, query)).status, 401);
    const stranger = await GET(signedIn(STRANGER), query);
    assert.equal(stranger.status, 403);
    assert.equal(stranger.body.ok, false);
    assert.equal(typeof stranger.body.error, "string");
  }
  assert.equal((await POST(ANONYMOUS, { action: "blob.has", sha256: [] })).status, 401);
  assert.equal((await POST(signedIn(STRANGER), { action: "propose", request: {} })).status, 403);
});

test("lifecycle: propose, supersede, accept, applied", async () => {
  const first = await upload(signedIn(EDITOR), png(256, 256, 1));
  assert.deepEqual(first.answer.body, { ok: true, sha256: first.sha256, bytes: first.bytes, existed: false });
  assert.equal((await upload(signedIn(EDITOR), png(256, 256, 1))).answer.body.existed, true, "the same file is not stored twice");

  const unknown = "f".repeat(64);
  const has = await POST(signedIn(VIEWER), { action: "blob.has", sha256: [first.sha256, unknown] });
  assert.deepEqual(has.body, { ok: true, missing: [unknown] });

  const proposed = await propose(signedIn(EDITOR, "acct-editor"), [fileChange(first.sha256, first.bytes, { baseSha256: "a".repeat(64) }), textChange()]);
  assert.equal(proposed.status, 200, JSON.stringify(proposed.body));
  assert.deepEqual(proposed.body.superseded, []);
  const one: ChangeRequest = proposed.body.request;
  assert.match(one.id, /^cr_[A-Za-z0-9_-]{26,}$/);
  assert.equal(one.format, "stl.change-request/1");
  assert.equal(one.project, PROJECT);
  assert.equal(one.state, "pending");
  assert.equal(one.revision, 1);
  assert.deepEqual(one.author, { email: EDITOR, name: "Edie Editor", accountId: "acct-editor" });
  assert.equal(one.createdAt, one.updatedAt);
  assert.equal(one.decision, null);
  assert.equal(one.applied, null);
  assert.deepEqual(one.origin, { kind: "entry", id: "entry-17", label: "Makeshift Sickle", field: "iconImage" });
  assert.deepEqual(one.subject, { kind: "item", id: "makeshift_sickle" });
  assert.deepEqual(one.changes[0], { kind: "file", target: "item-icons", path: ICON_PATH, sha256: first.sha256, bytes: first.bytes, mediaType: "image/png", baseSha256: "a".repeat(64) });
  assert.deepEqual(one.changes[1], textChange());
  assert.deepEqual(one.history, [{ at: one.createdAt, by: { email: EDITOR, name: "Edie Editor" }, event: "proposed", note: "" }]);

  // A freelancer proposes another icon for the same file: the older pending request is replaced.
  const second = await upload(signedIn(FREELANCER), png(256, 256, 2));
  const replacement = await propose(signedIn(FREELANCER), [fileChange(second.sha256, second.bytes)]);
  assert.deepEqual(replacement.body.superseded, [one.id]);
  const two: ChangeRequest = replacement.body.request;
  const oneNow = await fetchRequest(one.id);
  assert.equal(oneNow.state, "superseded");
  assert.equal(oneNow.revision, 2);
  assert.deepEqual(oneNow.history.map((entry) => entry.event), ["proposed", "superseded"]);
  assert.equal(oneNow.history[1].note, `Replaced by ${two.id}`);
  assert.equal(oneNow.history[1].by.email, FREELANCER);

  const accepted = await decide(signedIn(MAIN_ADMIN, "acct-owner"), two.id, "accept", { note: "Looks right", ifRevision: 1 });
  assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
  assert.equal(accepted.body.request.state, "accepted");
  assert.equal(accepted.body.request.revision, 2);
  assert.deepEqual(accepted.body.request.decision, {
    decision: "accept",
    by: { email: MAIN_ADMIN, name: "Sebastien / Main Admin", accountId: "acct-owner" },
    at: accepted.body.request.updatedAt,
    note: "Looks right",
    via: "workshop",
    force: false
  });

  const done = await applied(signedIn(MAIN_ADMIN), two.id, "applied", { detail: "1 file written", backup: "journal-0001", ifRevision: 2 });
  assert.equal(done.status, 200);
  const final: ChangeRequest = done.body.request;
  assert.equal(final.state, "applied");
  assert.equal(final.revision, 3);
  assert.deepEqual(final.applied, {
    at: final.updatedAt,
    by: { email: MAIN_ADMIN, name: "Sebastien / Main Admin" },
    result: "applied",
    detail: "1 file written",
    backup: "journal-0001"
  });
  assert.deepEqual(final.history.map((entry) => entry.event), ["proposed", "accepted", "applied"]);
  assert.deepEqual(await fetchRequest(two.id), final, "what was answered is what was stored");

  // Applied is final.
  for (const again of [await decide(signedIn(MAIN_ADMIN), two.id, "decline"), await applied(signedIn(MAIN_ADMIN), two.id, "applied"), await POST(signedIn(MAIN_ADMIN), { action: "withdraw", id: two.id })]) {
    assert.equal(again.status, 409);
    assert.equal(again.body.request.state, "applied");
  }
});

test("lifecycle: conflict, force accept, applied", async () => {
  const request = await proposeIcon(signedIn(EDITOR), 1);
  // Accepted in the Cook Book's own UI: `via` defaults to "source".
  const accepted = await POST(signedIn(SECOND_ADMIN), { action: "decide", id: request.id, decision: "accept" });
  assert.equal(accepted.body.request.decision.via, "source");
  // `force` means nothing on a request that was never reported as conflicted.
  assert.equal(accepted.body.request.decision.force, false);

  const conflict = await applied(signedIn(MAIN_ADMIN), request.id, "conflicted", { detail: "The icon changed in the project" });
  assert.equal(conflict.body.request.state, "conflicted");
  assert.equal(conflict.body.request.applied.result, "conflicted");

  // Workshop cannot report "applied" for something that is not accepted.
  assert.equal((await applied(signedIn(MAIN_ADMIN), request.id, "applied")).status, 409);

  const forced = await decide(signedIn(MAIN_ADMIN), request.id, "accept", { force: true });
  assert.equal(forced.status, 200);
  assert.equal(forced.body.request.state, "accepted");
  assert.equal(forced.body.request.decision.force, true);

  const done = await applied(signedIn(MAIN_ADMIN), request.id, "applied");
  assert.equal(done.body.request.state, "applied");
  assert.equal(done.body.request.revision, 5, "one revision per state change; the refused call changed nothing");
  assert.deepEqual(done.body.request.history.map((entry: { event: string }) => entry.event), ["proposed", "accepted", "conflicted", "accepted", "applied"]);
});

test("decline: from pending, accepted and conflicted, with a note", async () => {
  const pending = await proposeIcon(signedIn(EDITOR), 1, "Assets/UI/icons/items/A.png");
  const declined = await decide(signedIn(MAIN_ADMIN), pending.id, "decline", { note: "Wrong palette" });
  assert.equal(declined.body.request.state, "declined");
  assert.equal(declined.body.request.decision.decision, "decline");
  assert.equal(declined.body.request.decision.note, "Wrong palette");
  assert.equal(declined.body.request.history[1].note, "Wrong palette");
  assert.equal((await decide(signedIn(MAIN_ADMIN), pending.id, "accept")).status, 409, "declined is final");

  const acceptedFirst = await proposeIcon(signedIn(EDITOR), 2, "Assets/UI/icons/items/B.png");
  await decide(signedIn(MAIN_ADMIN), acceptedFirst.id, "accept");
  assert.equal((await decide(signedIn(MAIN_ADMIN), acceptedFirst.id, "decline")).body.request.state, "declined");

  const conflicted = await proposeIcon(signedIn(EDITOR), 3, "Assets/UI/icons/items/C.png");
  await decide(signedIn(MAIN_ADMIN), conflicted.id, "accept");
  await applied(signedIn(MAIN_ADMIN), conflicted.id, "conflicted");
  assert.equal((await decide(signedIn(MAIN_ADMIN), conflicted.id, "decline")).body.request.state, "declined");
});

test("withdraw: the author or an admin, never a stranger to the request", async () => {
  const mine = await proposeIcon(signedIn(EDITOR), 1, "Assets/UI/icons/items/A.png");

  const other = await POST(signedIn(OTHER_EDITOR), { action: "withdraw", id: mine.id, ifRevision: 1 });
  assert.equal(other.status, 403);
  assert.equal((await POST(signedIn(VIEWER), { action: "withdraw", id: mine.id })).status, 403);
  assert.equal((await fetchRequest(mine.id)).state, "pending");

  const withdrawn = await POST(signedIn(EDITOR), { action: "withdraw", id: mine.id, ifRevision: 1 });
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.body.request.state, "withdrawn");
  assert.deepEqual(withdrawn.body.request.history.map((entry: { event: string }) => entry.event), ["proposed", "withdrawn"]);
  assert.equal((await POST(signedIn(EDITOR), { action: "withdraw", id: mine.id })).status, 409, "withdrawn is final");

  const theirs = await proposeIcon(signedIn(FREELANCER), 2, "Assets/UI/icons/items/B.png");
  const byAdmin = await POST(signedIn(SECOND_ADMIN), { action: "withdraw", id: theirs.id });
  assert.equal(byAdmin.body.request.state, "withdrawn");
  assert.equal(byAdmin.body.request.history[1].by.email, SECOND_ADMIN);

  // Only a pending request can be withdrawn.
  const accepted = await proposeIcon(signedIn(EDITOR), 3, "Assets/UI/icons/items/C.png");
  await decide(signedIn(MAIN_ADMIN), accepted.id, "accept");
  assert.equal((await POST(signedIn(EDITOR), { action: "withdraw", id: accepted.id })).status, 409);
});

test("a stale ifRevision is answered 409 with the current request", async () => {
  const request = await proposeIcon(signedIn(EDITOR), 1);
  await decide(signedIn(MAIN_ADMIN), request.id, "accept", { ifRevision: 1 });

  const stale = await decide(signedIn(SECOND_ADMIN), request.id, "decline", { ifRevision: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.ok, false);
  assert.equal(typeof stale.body.error, "string");
  assert.equal(stale.body.request.id, request.id);
  assert.equal(stale.body.request.revision, 2);
  assert.equal(stale.body.request.state, "accepted");
  assert.equal((await fetchRequest(request.id)).state, "accepted", "nothing changed");

  assert.equal((await applied(signedIn(MAIN_ADMIN), request.id, "applied", { ifRevision: 7 })).status, 409);
  assert.equal((await applied(signedIn(MAIN_ADMIN), request.id, "applied", { ifRevision: "2" })).status, 400);
  assert.equal((await applied(signedIn(MAIN_ADMIN), request.id, "applied", { ifRevision: 2 })).status, 200);
});

test("two decisions at the same moment: one wins, the other gets 409", async () => {
  const request = await proposeIcon(signedIn(EDITOR), 1);
  const results = await Promise.all([
    decide(signedIn(MAIN_ADMIN), request.id, "accept", { ifRevision: 1 }),
    decide(signedIn(SECOND_ADMIN), request.id, "decline", { ifRevision: 1 })
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 409]);
  const winner = results.find((result) => result.status === 200) as Answer;
  const loser = results.find((result) => result.status === 409) as Answer;
  const stored = await fetchRequest(request.id);
  assert.equal(stored.revision, 2);
  assert.equal(stored.state, winner.body.request.state);
  assert.deepEqual(loser.body.request, stored, "the loser is handed the version that won");
});

test("roles: a viewer can look but not propose, and only an admin decides", async () => {
  const request = await proposeIcon(signedIn(EDITOR), 1);
  const data = png(64, 64, 9);
  const blob = { action: "blob.put", sha256: sha256Hex(data), mediaType: "image/png", base64: data.toString("base64") };

  // A viewer may read everything.
  assert.equal((await GET(signedIn(VIEWER), { action: "list", project: PROJECT })).status, 200);
  assert.equal((await GET(signedIn(VIEWER), { action: "get", project: PROJECT, id: request.id })).status, 200);
  assert.equal((await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).status, 200);
  assert.equal((await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256: (request.changes[0] as { sha256: string }).sha256 })).status, 200);
  assert.equal((await POST(signedIn(VIEWER), { action: "blob.has", sha256: [] })).status, 200);

  // ...but may not upload or propose.
  assert.equal((await POST(signedIn(VIEWER), blob)).status, 403);
  const viewerPropose = await propose(signedIn(VIEWER), [textChange()]);
  assert.equal(viewerPropose.status, 403);
  assert.match(viewerPropose.body.error, /view only/);
  // Freelancers and editors may.
  assert.equal((await POST(signedIn(FREELANCER), blob)).status, 200);
  assert.equal((await propose(signedIn(FREELANCER), [textChange()])).status, 200);

  // Deciding, reporting an apply and publishing the catalogue are for admins.
  for (const headers of [signedIn(VIEWER), signedIn(FREELANCER), signedIn(EDITOR)]) {
    assert.equal((await decide(headers, request.id, "accept")).status, 403);
    assert.equal((await decide(headers, request.id, "decline")).status, 403);
    assert.equal((await applied(headers, request.id, "applied")).status, 403);
    assert.equal((await POST(headers, { action: "catalogue.put", catalogue: { targets: TARGETS, entries: [] } })).status, 403);
  }
  assert.equal((await fetchRequest(request.id)).state, "pending");
  assert.equal((await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).body.catalogue, null);
  assert.equal((await decide(signedIn(SECOND_ADMIN), request.id, "accept")).status, 200);
});

test("list: newest first, filtered by state, limited", async () => {
  const a = await proposeIcon(signedIn(EDITOR), 1, "Assets/UI/icons/items/A.png");
  const b = await proposeIcon(signedIn(EDITOR), 2, "Assets/UI/icons/items/B.png");
  const c = await proposeIcon(signedIn(FREELANCER), 3, "Assets/UI/icons/items/C.png");
  await decide(signedIn(MAIN_ADMIN), b.id, "accept");

  const ids = async (query: Record<string, string>) => {
    const answer = await GET(signedIn(VIEWER), { action: "list", project: PROJECT, ...query });
    assert.equal(answer.status, 200, JSON.stringify(answer.body));
    return answer.body.requests.map((request: ChangeRequest) => request.id);
  };
  assert.deepEqual(await ids({}), [c.id, b.id, a.id]);
  assert.deepEqual(await ids({ state: "pending" }), [c.id, a.id]);
  assert.deepEqual(await ids({ state: "pending,accepted" }), [c.id, b.id, a.id]);
  assert.deepEqual(await ids({ state: "accepted,conflicted" }), [b.id]);
  assert.deepEqual(await ids({ state: "declined" }), []);
  assert.deepEqual(await ids({ limit: "2" }), [c.id, b.id]);

  assert.equal((await GET(signedIn(VIEWER), { action: "list", project: PROJECT, state: "pending,nonsense" })).status, 400);
  assert.equal((await GET(signedIn(VIEWER), { action: "list", project: PROJECT, limit: "0" })).status, 400);
  assert.equal((await GET(signedIn(VIEWER), { action: "get", project: PROJECT, id: "cr_doesnotexist0000000000000" })).status, 404);
  assert.equal((await GET(signedIn(VIEWER), { action: "get", project: PROJECT, id: "../../etc/passwd" })).status, 400);
  assert.equal((await GET(signedIn(VIEWER), { action: "dump", project: PROJECT })).status, 400);
});

test("superseding only replaces pending requests that share a file or document", async () => {
  const icon = await proposeIcon(signedIn(EDITOR), 1);
  const otherIcon = await proposeIcon(signedIn(EDITOR), 2, "Assets/UI/icons/items/Other.png");
  const accepted = await propose(signedIn(EDITOR), [textChange()]);
  await decide(signedIn(MAIN_ADMIN), accepted.body.request.id, "accept");

  // Same icon path (different letter case: the project lives on a case-insensitive disk) and the same document.
  const { sha256, bytes } = await upload(signedIn(FREELANCER), png(256, 256, 3));
  const both = await propose(signedIn(FREELANCER), [
    fileChange(sha256, bytes, { path: "Assets/UI/icons/items/makeshiftsickle.png" }),
    textChange({ set: { description: "A bent blade." }, base: {} })
  ]);
  assert.deepEqual(both.body.superseded, [icon.id]);
  assert.equal((await fetchRequest(icon.id)).state, "superseded");
  assert.equal((await fetchRequest(otherIcon.id)).state, "pending", "a different file is left alone");
  assert.equal((await fetchRequest(accepted.body.request.id)).state, "accepted", "an accepted request is not replaced");
  assert.deepEqual(changeKeys(both.body.request), [
    "file:assets/ui/icons/items/makeshiftsickle.png",
    `json-fields:${ITEM_PATH.toLowerCase()}`
  ]);
});

test("propose refuses paths that leave the project or reach protected folders", async () => {
  const { sha256, bytes } = await upload(signedIn(EDITOR), png());
  const refusedPaths = [
    "../outside.png",
    "Assets/../../outside.png",
    "Assets/UI/../../../Windows/x.png",
    "/etc/passwd",
    "/Assets/UI/icons/items/A.png",
    "C:/Windows/system32/x.png",
    "C:\\Windows\\x.png",
    "Assets\\UI\\icons\\items\\A.png",
    "Assets//icons/A.png",
    "Assets/./A.png",
    "Assets/UI/icons/items/",
    ".git/config",
    ".stl/inbox/journal.jsonl",
    "Assets/.STL/x.png",
    "node_modules/pkg/index.png",
    "Builds/win/game.png",
    "builds/win/game.png",
    "Assets/icon.png:stream",
    "Assets/icons/*.png",
    "Assets/trailing./A.png",
    "Assets/ lead/A.png",
    "Assets/nul\u0000byte.png",
    "",
    `Assets/${"a".repeat(400)}.png`
  ];
  for (const badPath of refusedPaths) {
    const answer = await propose(signedIn(EDITOR), [fileChange(sha256, bytes, { path: badPath })]);
    assert.equal(answer.status, 400, `file path ${JSON.stringify(badPath)}`);
    assert.equal(answer.body.ok, false);
    assert.notEqual(projectPathProblem(badPath), "", badPath);
    const text = await propose(signedIn(EDITOR), [textChange({ path: badPath })]);
    assert.equal(text.status, 400, `document path ${JSON.stringify(badPath)}`);
  }
  assert.equal((await propose(signedIn(EDITOR), [fileChange(sha256, bytes, { path: 42 })])).status, 400);
  assert.equal(projectPathProblem(ICON_PATH), "");
  assert.equal(projectPathProblem("Assets/My Icons/Makeshift Sickle (v2).png"), "");
  assert.equal((await GET(signedIn(VIEWER), { action: "list", project: PROJECT })).body.requests.length, 0, "nothing was stored");
});

test("propose refuses bad hashes, sizes, counts and values", async () => {
  const { sha256, bytes } = await upload(signedIn(EDITOR), png());
  const bad = async (changes: unknown, extra: Record<string, unknown> = {}) => {
    const answer = await propose(signedIn(EDITOR), changes as unknown[], extra);
    assert.equal(answer.body.ok, false);
    return answer.status;
  };

  assert.equal(await bad([fileChange("abc123", bytes)]), 400, "short hash");
  assert.equal(await bad([fileChange("g".repeat(64), bytes)]), 400, "not hex");
  assert.equal(await bad([fileChange(`${sha256}00`, bytes)]), 400, "long hash");
  assert.equal(await bad([fileChange(sha256, bytes, { baseSha256: "nope" })]), 400, "bad base hash");
  assert.equal(await bad([fileChange("e".repeat(64), bytes)]), 400, "file was never uploaded");
  assert.equal(await bad([fileChange(sha256, bytes + 1)]), 400, "size does not match the upload");
  assert.equal(await bad([fileChange(sha256, bytes, { mediaType: "image/jpeg" })]), 400, "type does not match the upload");
  assert.equal(await bad([fileChange(sha256, bytes, { mediaType: "text/html" })]), 400, "type not accepted");
  assert.equal(await bad([fileChange(sha256, bytes, { target: "Not A Target" })]), 400);
  assert.equal(await bad([{ kind: "delete", target: "item-icons", path: ICON_PATH }]), 400, "unknown kind");

  assert.equal(await bad([]), 400, "no changes");
  assert.equal(await bad("everything"), 400);
  assert.equal(await bad(Array.from({ length: 9 }, (_, index) => textChange({ path: `Assets/Gameplay/TalesOfTheTavern/item_${index}.item.json` }))), 400, "more than 8 changes");
  assert.equal(await bad([textChange(), textChange({ set: { description: "again" } })]), 400, "same document twice");

  assert.equal(await bad([textChange()], { title: "" }), 400, "no title");
  assert.equal(await bad([textChange()], { title: "t".repeat(161) }), 400);
  assert.equal(await bad([textChange()], { summary: "s".repeat(2001) }), 400);
  assert.equal(await bad([textChange({ set: { name: "n".repeat(4001) } })]), 400);
  assert.equal(await bad([textChange({ set: { name: { nested: true } } })]), 400);
  assert.equal(await bad([textChange({ set: { name: ["a"] } })]), 400);
  assert.equal(await bad([textChange({ set: { name: null } })]), 400);
  assert.equal(await bad([textChange({ set: {} })]), 400);
  assert.equal(await bad([textChange({ set: JSON.parse('{"__proto__":"x"}') })]), 400);
  assert.equal(await bad([textChange({ set: { "bad name": "x" } })]), 400);

  // The limits themselves are accepted, and so are numbers and booleans.
  const atLimit = await propose(signedIn(EDITOR), Array.from({ length: 8 }, (_, index) => textChange({
    path: `Assets/Gameplay/TalesOfTheTavern/item_${index}.item.json`,
    set: { name: "n".repeat(4000), stack: 12, rare: false },
    base: { name: null }
  })), { title: "t".repeat(160), summary: "s".repeat(2000), origin: undefined, subject: undefined });
  assert.equal(atLimit.status, 200, JSON.stringify(atLimit.body));
  assert.equal(atLimit.body.request.origin, null);
  assert.equal(atLimit.body.request.subject, null);

  assert.equal((await POST(signedIn(EDITOR), { action: "propose", project: "another-game", request: {} })).status, 404, "unknown project");
  assert.equal((await POST(signedIn(EDITOR), { action: "propose", project: "../x", request: {} })).status, 400);
  assert.equal((await POST(signedIn(EDITOR), { action: "propose" })).status, 400);
  assert.equal((await POST(signedIn(EDITOR), { action: "explode" })).status, 400);
});

test("blob.put recomputes the hash and refuses a mismatch", async () => {
  const data = png(64, 64, 5);
  const base64 = data.toString("base64");
  const put = (body: Record<string, unknown>) => POST(signedIn(EDITOR), { action: "blob.put", mediaType: "image/png", base64, sha256: sha256Hex(data), ...body });

  const wrong = await put({ sha256: sha256Hex(Buffer.from("something else")) });
  assert.equal(wrong.status, 400);
  assert.match(wrong.body.error, /does not match/);
  assert.deepEqual((await POST(signedIn(EDITOR), { action: "blob.has", sha256: [sha256Hex(data), sha256Hex(Buffer.from("something else"))] })).body.missing.length, 2, "nothing was stored under either hash");

  assert.equal((await put({ sha256: "zz" })).status, 400);
  assert.equal((await put({ base64: "not base64!!" })).status, 400);
  assert.equal((await put({ base64: "" })).status, 400);
  assert.equal((await put({ mediaType: "text/html" })).status, 400);
  assert.equal((await put({ mediaType: "image/svg+xml" })).status, 400);
  const notPng = Buffer.from("<script>alert(1)</script>");
  assert.equal((await put({ base64: notPng.toString("base64"), sha256: sha256Hex(notPng) })).status, 400, "claims PNG but is not one");

  // The hash is accepted in upper case too, and stored in lower case.
  const upper = await put({ sha256: sha256Hex(data).toUpperCase() });
  assert.equal(upper.status, 200);
  assert.equal(upper.body.sha256, sha256Hex(data));
});

test("blob.put refuses files over 3 MB with 413", async () => {
  const tooBig = Buffer.alloc(3 * 1024 * 1024 + 1, 7);
  const answer = await POST(signedIn(EDITOR), { action: "blob.put", mediaType: "application/octet-stream", sha256: sha256Hex(tooBig), base64: tooBig.toString("base64") });
  assert.equal(answer.status, 413);
  assert.equal(answer.body.ok, false);

  const exactly = Buffer.alloc(3 * 1024 * 1024, 7);
  const allowed = await POST(signedIn(EDITOR), { action: "blob.put", mediaType: "application/octet-stream", sha256: sha256Hex(exactly), base64: exactly.toString("base64") });
  assert.equal(allowed.status, 200);
  assert.equal(allowed.body.bytes, 3 * 1024 * 1024);
});

test("blob: the stored bytes come back raw with their type, an ETag and a long private cache", async () => {
  const data = png(128, 128, 4);
  const { sha256 } = await upload(signedIn(EDITOR), data);
  const answer = await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256 });
  assert.equal(answer.status, 200);
  assert.equal(answer.body, undefined, "not JSON");
  assert.ok(answer.raw && answer.raw.equals(data));
  assert.equal(answer.headers?.["Content-Type"], "image/png");
  assert.equal(answer.headers?.ETag, `"${sha256}"`);
  assert.equal(answer.headers?.["Cache-Control"], "private, max-age=31536000, immutable");
  assert.equal(answer.headers?.["X-Content-Type-Options"], "nosniff");

  const cached = await handleChangesRequest(
    { method: "GET", url: `/api/changes?action=blob&project=${PROJECT}&sha256=${sha256}`, headers: { ...signedIn(VIEWER), "if-none-match": `"${sha256}"` } },
    deps()
  );
  assert.equal(cached.status, 304);
  assert.equal(cached.raw?.length, 0);

  const missing = await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256: "0".repeat(64) });
  assert.equal(missing.status, 404);
  assert.equal(missing.body.ok, false);
  assert.equal((await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256: "../../secret" })).status, 400);
  assert.equal((await GET(ANONYMOUS, { action: "blob", project: PROJECT, sha256 })).status, 401);
});

test("catalogue: an admin publishes it and every member can read it", async () => {
  assert.deepEqual((await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).body, { ok: true, catalogue: null });

  const entries = [{
    kind: "item",
    id: "makeshift_sickle",
    label: "Makeshift Sickle",
    fields: { name: "Makeshift Sickle", description: "A bent blade.", category: "tool", type: "sickle" },
    document: { path: ITEM_PATH, sha256: "b".repeat(64) },
    files: { icon: { path: ICON_PATH, sha256: "c".repeat(64), bytes: 48213, mediaType: "image/png", width: 256, height: 256 } }
  }];
  const put = await POST(signedIn(MAIN_ADMIN), {
    action: "catalogue.put",
    catalogue: { format: "stl.change-catalogue/1", project: PROJECT, publishedAt: "1999-01-01T00:00:00.000Z", publishedBy: { email: "someone@else.test", name: "Not Me" }, targets: TARGETS, entries }
  });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.deepEqual(Object.keys(put.body).sort(), ["ok", "publishedAt"]);

  const read = await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT });
  assert.deepEqual(read.body.catalogue, {
    format: "stl.change-catalogue/1",
    project: PROJECT,
    // Who published and when is the server's answer, not the caller's claim.
    publishedAt: put.body.publishedAt,
    publishedBy: { email: MAIN_ADMIN, name: "Sebastien / Main Admin" },
    targets: TARGETS,
    entries
  });
  assert.notEqual(put.body.publishedAt, "1999-01-01T00:00:00.000Z");

  // Publishing again replaces it.
  await POST(signedIn(SECOND_ADMIN), { action: "catalogue.put", catalogue: { targets: [TARGETS[0]], entries: [] } });
  const replaced = (await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).body.catalogue;
  assert.equal(replaced.targets.length, 1);
  assert.equal(replaced.publishedBy.email, SECOND_ADMIN);

  const badCatalogues = [
    undefined,
    { targets: "x", entries: [] },
    { targets: TARGETS },
    { targets: TARGETS, entries: [], project: "another-game" },
    { targets: TARGETS, entries: [], format: "stl.change-catalogue/2" },
    { targets: [{ id: "x", kind: "file", match: "../**" }], entries: [] },
    { targets: [{ id: "x", kind: "file", match: "/abs/*.png" }], entries: [] },
    { targets: [{ id: "x", kind: "file", match: ".git/**" }], entries: [] },
    { targets: [{ id: "Bad Id", kind: "file", match: "Assets/*.png" }], entries: [] },
    { targets: [{ id: "x", kind: "folder", match: "Assets/*.png" }], entries: [] },
    { targets: [{ id: "x", kind: "json-fields", match: "Assets/*.json" }], entries: [] },
    { targets: [TARGETS[0], TARGETS[0]], entries: [] },
    { targets: TARGETS, entries: [{ label: "no id" }] }
  ];
  for (const catalogue of badCatalogues) {
    assert.equal((await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue })).status, 400, JSON.stringify(catalogue));
  }
});

test("globs: * stays inside one folder, ** crosses folders", () => {
  assert.equal(matchesGlob("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/Sickle.png"), true);
  assert.equal(matchesGlob("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/sub/Sickle.png"), false);
  assert.equal(matchesGlob("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/Sickle.jpg"), false);
  assert.equal(matchesGlob("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/Sickle.png.exe"), false);
  assert.equal(matchesGlob("Assets/UI/icons/items/*.png", "Other/Assets/UI/icons/items/Sickle.png"), false);
  assert.equal(matchesGlob("Assets/*/icon.png", "Assets/a/icon.png"), true);
  assert.equal(matchesGlob("Assets/*/icon.png", "Assets/a/b/icon.png"), false);
  assert.equal(matchesGlob("Assets/*/icon.png", "Assets/icon.png"), false);

  assert.equal(matchesGlob("Assets/Art/**/*.png", "Assets/Art/a.png"), true);
  assert.equal(matchesGlob("Assets/Art/**/*.png", "Assets/Art/x/a.png"), true);
  assert.equal(matchesGlob("Assets/Art/**/*.png", "Assets/Art/x/y/z/a.png"), true);
  assert.equal(matchesGlob("Assets/Art/**/*.png", "Assets/Artwork/a.png"), false);
  assert.equal(matchesGlob("Assets/Art/**/*.png", "Assets/Art/x/a.jpg"), false);
  assert.equal(matchesGlob("Assets/Art/**", "Assets/Art/x/y/a.anything"), true);
  assert.equal(matchesGlob("Assets/Art/**", "Assets/Other/a.png"), false);

  // Everything else in a pattern is literal.
  assert.equal(matchesGlob("Assets/a.b+c (1)/[x]/*.png", "Assets/a.b+c (1)/[x]/i.png"), true);
  assert.equal(matchesGlob("Assets/a.b/*.png", "Assets/aXb/i.png"), false);
  assert.equal(globToRegExp("*.item.json").test("x.item.json"), true);
  assert.equal(globToRegExp("*.item.json").test("x.itemXjson"), false);
});

test("with a catalogue stored, a change must fit one of its targets", async () => {
  await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets: TARGETS, entries: [] } });
  const icon = await upload(signedIn(EDITOR), png(256, 256, 1));
  const huge = await upload(signedIn(EDITOR), png(1024, 512, 2));
  const tall = await upload(signedIn(EDITOR), png(512, 513, 3));
  const jpeg = await upload(signedIn(EDITOR), Buffer.from("jpeg-bytes"), "image/jpeg");
  const refused = async (change: unknown, pattern: RegExp) => {
    const answer = await propose(signedIn(EDITOR), [change]);
    assert.equal(answer.status, 400, JSON.stringify(answer.body));
    assert.match(answer.body.error, pattern);
  };

  assert.equal((await propose(signedIn(EDITOR), [fileChange(icon.sha256, icon.bytes)])).status, 200);
  assert.equal((await propose(signedIn(EDITOR), [textChange({ set: { name: "A", description: "B" } })])).status, 200);
  // `**` reaches into folders; `*` does not.
  assert.equal((await propose(signedIn(EDITOR), [fileChange(icon.sha256, icon.bytes, { target: "any-art", path: "Assets/Art/Creatures/Slime/idle.png" })])).status, 200);
  await refused(fileChange(icon.sha256, icon.bytes, { path: "Assets/UI/icons/items/Deep/Sickle.png" }), /may change/);

  await refused(fileChange(icon.sha256, icon.bytes, { path: "Assets/UI/hud/Health.png" }), /may change/);
  await refused(fileChange(icon.sha256, icon.bytes, { target: "no-such-target" }), /no target/);
  await refused(fileChange(icon.sha256, icon.bytes, { target: "item-text" }), /kind of change/);
  await refused(textChange({ target: "item-icons" }), /kind of change/);
  await refused(textChange({ path: "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.recipe.json" }), /may change/);
  await refused(textChange({ set: { name: "A", price: 5 } }), /"price"/);
  await refused(fileChange(jpeg.sha256, jpeg.bytes, { mediaType: "image/jpeg", path: "Assets/UI/icons/items/Sickle.png" }), /must be image\/png/);
  await refused(fileChange(huge.sha256, huge.bytes), /1024x512/);
  await refused(fileChange(tall.sha256, tall.bytes), /512x513/);
  assert.deepEqual(readPngSize(png(512, 513)), { width: 512, height: 513 });
  assert.equal(readPngSize(Buffer.from("not a png at all, just text")), null);

  // A stricter size limit in the catalogue is honoured.
  await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets: [{ ...TARGETS[0], maxBytes: 20 }], entries: [] } });
  await refused(fileChange(icon.sha256, icon.bytes), /larger than/);
});

test("without a catalogue, a well-formed change is accepted for Workshop to check", async () => {
  const { sha256, bytes } = await upload(signedIn(EDITOR), png());
  const answer = await propose(signedIn(EDITOR), [fileChange(sha256, bytes, { target: "whatever-target", path: "Assets/Anywhere/New.png" })]);
  assert.equal(answer.status, 200);
});

test("account links round trip through the store", async () => {
  assert.equal(await findAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"), null);
  const linked = await saveAccountLink(store, { accountId: "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10", email: " Editor@Team.Test ", name: "Edie" }, new Date("2026-12-01T09:00:00.000Z"));
  assert.deepEqual(linked, { accountId: "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10", email: EDITOR, name: "Edie", linkedAt: "2026-12-01T09:00:00.000Z" });
  assert.deepEqual(await findAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"), linked);

  // Linking again replaces the link.
  await saveAccountLink(store, { accountId: "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10", email: FREELANCER }, new Date("2026-12-02T09:00:00.000Z"));
  assert.equal((await findAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"))?.email, FREELANCER);

  await assert.rejects(saveAccountLink(store, { accountId: "../../escape", email: EDITOR }), /account id/);
  await assert.rejects(saveAccountLink(store, { accountId: "ok-id", email: "not-an-email" }), /email/);
  assert.equal(await findAccountLink(store, "../../escape"), null);

  // An admin removes a link (DELETE /api/session?mode=link): gone, and removing it again is not an error.
  assert.equal(await removeAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"), true);
  assert.equal(await findAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"), null);
  assert.equal(await removeAccountLink(store, "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10"), false);
  await assert.rejects(removeAccountLink(store, "../../escape"), /account id/);
});

test("the state machine", () => {
  const states: ChangeState[] = ["pending", "accepted", "applied", "declined", "conflicted", "superseded", "withdrawn"];
  const table = (transition: Parameters<typeof nextChangeState>[1]) => states.map((state) => nextChangeState(state, transition));
  const accept = { type: "decide", decision: "accept", note: "", force: false, via: "source" } as const;
  const decline = { ...accept, decision: "decline" } as const;

  assert.deepEqual(table(accept), ["accepted", null, null, null, "accepted", null, null]);
  assert.deepEqual(table(decline), ["declined", "declined", null, null, "declined", null, null]);
  assert.deepEqual(table({ type: "withdraw" }), ["withdrawn", null, null, null, null, null, null]);
  assert.deepEqual(table({ type: "supersede", by: "cr_x" }), ["superseded", null, null, null, null, null, null]);
  assert.deepEqual(table({ type: "applied", result: "applied", detail: "", backup: "" }), [null, "applied", null, null, null, null, null]);
  assert.deepEqual(table({ type: "applied", result: "conflicted", detail: "", backup: "" }), [null, "conflicted", null, null, null, null, null]);
});

test("without a store the API says game changes are not set up, and info still answers", async () => {
  assert.equal((await GET(signedIn(EDITOR), { action: "info" }, { store: null })).status, 200);
  for (const answer of [
    await GET(signedIn(EDITOR), { action: "list", project: PROJECT }, { store: null }),
    await GET(signedIn(EDITOR), { action: "catalogue", project: PROJECT }, { store: null }),
    await POST(signedIn(EDITOR), { action: "blob.has", sha256: [] }, { store: null }),
    await POST(signedIn(EDITOR), { action: "propose", request: {} }, { store: null })
  ]) {
    assert.equal(answer.status, 503);
    assert.deepEqual(answer.body, { ok: false, error: NOT_SET_UP_ERROR });
  }
  // Sign-in and role are still checked first.
  assert.equal((await GET(ANONYMOUS, { action: "list", project: PROJECT }, { store: null })).status, 401);
  assert.equal((await POST(signedIn(VIEWER), { action: "propose", request: {} }, { store: null })).status, 403);
});

test("an unexpected store failure is a plain 500 that leaks nothing", async () => {
  const broken = new Proxy({}, { get: () => async () => { throw new Error("secret connection string postgres://user:pw@host"); } }) as ChangeStore;
  const originalError = console.error;
  console.error = () => {};
  try {
    const answer = await GET(signedIn(EDITOR), { action: "list", project: PROJECT }, { store: broken });
    assert.equal(answer.status, 500);
    assert.equal(answer.body.ok, false);
    assert.doesNotMatch(JSON.stringify(answer.body), /postgres|secret/);
  } finally {
    console.error = originalError;
  }
});

test("which projects and which store are used", () => {
  assert.deepEqual(configuredChangeProjects({} as NodeJS.ProcessEnv), ["tales-of-the-tavern"]);
  assert.deepEqual(configuredChangeProjects({ TAVERN_CHANGE_PROJECTS: " tales-of-the-tavern, Cave-In ,, ../bad " } as NodeJS.ProcessEnv), ["tales-of-the-tavern", "cave-in"]);

  const env = (values: Record<string, string>) => values as NodeJS.ProcessEnv;
  assert.equal(changeStoreChoice(env({ TAVERN_CHANGES_DIR: "some/dir", NODE_ENV: "production" }), true).kind, "file", "an explicit folder wins");
  assert.equal(changeStoreChoice(env({ TAVERN_CHANGES_DIR: "some/dir" }), false).directory, path.resolve("some/dir"));
  assert.equal(changeStoreChoice(env({ NODE_ENV: "production" }), true).kind, "supabase");
  assert.equal(changeStoreChoice(env({}), true).kind, "supabase");
  assert.equal(changeStoreChoice(env({}), false).kind, "file", "local development falls back to a folder");
  assert.equal(changeStoreChoice(env({ NODE_ENV: "development" }), false).directory, path.resolve(".tavern-changes"));
  assert.equal(changeStoreChoice(env({ NODE_ENV: "production" }), false).kind, "none", "production never invents a folder");
});

test("the file store keeps requests, files and the catalogue on disk and survives a restart", async () => {
  const folder = await fs.mkdtemp(path.join(directory, "restart-"));
  store = createFileChangeStore(folder);
  const request = await proposeIcon(signedIn(EDITOR), 1);
  await POST(signedIn(MAIN_ADMIN), { action: "catalogue.put", catalogue: { targets: TARGETS, entries: [] } });

  const leftovers = (await fs.readdir(path.join(folder, PROJECT, "requests"))).filter((name) => name.endsWith(".tmp"));
  assert.deepEqual(leftovers, [], "no temporary files left behind");
  assert.deepEqual(JSON.parse(await fs.readFile(path.join(folder, PROJECT, "requests", `${request.id}.json`), "utf8")), request);

  store = createFileChangeStore(folder);
  assert.deepEqual(await fetchRequest(request.id), request);
  assert.equal((await GET(signedIn(VIEWER), { action: "catalogue", project: PROJECT })).body.catalogue.targets.length, TARGETS.length);
  const sha256 = (request.changes[0] as { sha256: string }).sha256;
  assert.equal((await GET(signedIn(VIEWER), { action: "blob", project: PROJECT, sha256 })).status, 200);
  assert.deepEqual(guard.calls, [], "the file store never touches the network");
});
