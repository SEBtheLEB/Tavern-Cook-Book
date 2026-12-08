import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import os from "node:os";
import path from "node:path";
import {
  handleChangesRequest,
  MAX_BLOB_BYTES,
  publicOrigin,
  sha256Hex,
  sheetGridProblem,
  type ArtRequest,
  type ChangeCatalogue,
  type ChangeStore,
  type ChangeTarget
} from "../server/changeRequests.js";
import { createFileChangeStore } from "../server/changeStoreFile.js";
import { createSupabaseChangeStore, documentKey } from "../server/changeStoreSupabase.js";
import {
  EDITOR,
  fixedAuthorizer,
  FREELANCER,
  installFetchGuard,
  jsonResponse,
  MAIN_ADMIN,
  signedIn,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

// Art requests and the library (`assets`): Workshop asks for clips, an artist uploads sheets on
// the request's page and sends them to Workshop as sprite-sheet change requests.

const PROJECT = "tales-of-the-tavern";
const SPRITES: ChangeTarget = { id: "character-sprites", kind: "sprite-sheet", match: "Assets/**/*.png", document: "Characters/source.json", sets: ["critter_*", "gwen"], maxBytes: 33554432 };
const TARGETS = [
  { id: "item-icons", kind: "file", match: "Assets/UI/icons/items/*.png", mediaType: "image/png" },
  SPRITES
] as ChangeTarget[];

let directory = "";
let store: ChangeStore;
let clock = 0;
let ids = 0;
let guard: ReturnType<typeof installFetchGuard>;
const authorize = fixedAuthorizer();

before(async () => {
  useTestSessionSecret();
  guard = installFetchGuard();
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "tavern-art-test-"));
});
after(async () => {
  guard.restore();
  await fs.rm(directory, { recursive: true, force: true });
});
const catalogue = (targets: ChangeTarget[] = TARGETS): ChangeCatalogue => ({
  format: "stl.change-catalogue/1",
  project: PROJECT,
  publishedAt: "2026-12-01T08:00:00.000Z",
  publishedBy: { email: "seed@team.test", name: "Seed" },
  targets,
  entries: []
});
beforeEach(async () => {
  store = createFileChangeStore(await fs.mkdtemp(path.join(directory, "store-")));
  await store.putCatalogue(PROJECT, catalogue());
  clock = Date.UTC(2026, 11, 8, 9, 0, 0);
});

interface Answer { status: number; body: any }
const deps = () => ({
  store,
  authorize,
  projects: [PROJECT],
  now: () => new Date(clock += 1000),
  newDocumentId: (prefix: "ar" | "as") => `${prefix}_test${String(++ids).padStart(16, "0")}`
});
const at = (email: string): IncomingHttpHeaders => ({ ...signedIn(email), host: "cook.test", "x-forwarded-proto": "https" });
async function GET(email: string, query: Record<string, string>): Promise<Answer> {
  const url = `/api/changes?${new URLSearchParams({ project: PROJECT, ...query }).toString()}`;
  return await handleChangesRequest({ method: "GET", url, headers: at(email), body: {} }, deps()) as Answer;
}
async function POST(email: string, body: Record<string, unknown>): Promise<Answer> {
  return await handleChangesRequest({ method: "POST", url: "/api/changes", headers: at(email), body: { project: PROJECT, ...body } }, deps()) as Answer;
}

/** A PNG header with the given size, then `fill` bytes so files differ and can be large. */
function png(width: number, height: number, seed = 1, fill = 16): Buffer {
  const header = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header, 0);
  header.writeUInt32BE(13, 8);
  header.write("IHDR", 12, "latin1");
  header.writeUInt32BE(width, 16);
  header.writeUInt32BE(height, 20);
  return Buffer.concat([header, Buffer.alloc(fill, seed)]);
}
async function upload(email: string, data: Buffer, mediaType = "image/png") {
  const sha256 = sha256Hex(data);
  const answer = await POST(email, { action: "blob.put", sha256, mediaType, base64: data.toString("base64") });
  assert.equal(answer.status, 200, JSON.stringify(answer.body));
  return { sha256, bytes: data.length };
}
/** Uploads a large sheet in parts of one blob each. A part is not a picture by itself, so it is sent as plain bytes. */
async function uploadParts(email: string, data: Buffer) {
  const parts: string[] = [];
  for (let start = 0; start < data.length; start += MAX_BLOB_BYTES) parts.push((await upload(email, data.subarray(start, start + MAX_BLOB_BYTES), "application/octet-stream")).sha256);
  return { sha256: sha256Hex(data), bytes: data.length, parts };
}
const GRID = { frameWidth: 32, frameHeight: 32, columns: 4, rows: 1, frameCount: 4, fps: 8, loop: true };

async function makeRequest(email = EDITOR, slots?: unknown[]) {
  const stand = await upload(MAIN_ADMIN, png(32, 32, 9));
  return POST(email, {
    action: "artrequest.put",
    request: {
      title: "Whisker Wood critters",
      brief: "Tiny villagers, same scale as the stand-ins.",
      dueDate: "2026-12-20",
      target: "character-sprites",
      slots: slots || [
        { id: "s1", set: "critter_mole", setLabel: "Mole", clip: "mole_walk", label: "Mole · Walk", note: "", path: "Assets/Sprites/critter_mole/mole_walk.png", baseSha256: null, exists: true, kind: "sheet", want: { ...GRID }, reference: { sha256: stand.sha256, width: 32, height: 32 }, sheetReference: null },
        { id: "s2", set: "critter_mole", setLabel: "Mole", clip: "mole_idle", label: "Mole · Idle", note: "Blink once", path: "Assets/Sprites/critter_mole/mole_idle.png", baseSha256: null, exists: false, kind: "new", want: { frameWidth: null, frameHeight: null, columns: null, rows: null, frameCount: null, fps: 8, loop: true }, reference: null, sheetReference: null },
        { id: "s3", set: "gwen", setLabel: "Gwen", clip: "wave", label: "Gwen · Wave", note: "", path: "Assets/Characters/Gwen/wave.png", baseSha256: null, exists: false, kind: "new", want: { frameWidth: null, frameHeight: null, columns: null, rows: null, frameCount: null, fps: 10, loop: false }, reference: null, sheetReference: null }
      ]
    }
  });
}

test("info lists the library and art requests among the features", async () => {
  const answer = await handleChangesRequest({ method: "GET", url: "/api/changes?action=info", headers: at(VIEWER), body: {} }, deps()) as Answer;
  assert.deepEqual(answer.body.features, ["assets", "art-requests"]);
});

test("a catalogue may declare a sprite-sheet target, and a malformed one is refused", async () => {
  const put = (targets: unknown[]) => POST(MAIN_ADMIN, { action: "catalogue.put", catalogue: { targets, entries: [] } });
  assert.equal((await put(TARGETS)).status, 200);
  assert.equal((await put([{ id: "s", kind: "sprite-sheet", match: "Assets/**/*.png" }])).status, 400, "no document");
  assert.equal((await put([{ id: "s", kind: "sprite-sheet", match: "Assets/**/*.png", document: "../x.json" }])).status, 400);
  assert.equal((await put([{ id: "s", kind: "sprite-sheet", match: "Assets/**/*.png", document: "Characters/source.json", sets: ["a/b"] }])).status, 400);
});

test("a sprite-sheet change is checked against its target and its picture", async () => {
  const sheet = await upload(EDITOR, png(128, 32));
  const change = (extra: Record<string, unknown> = {}, grid: Record<string, unknown> = {}) => ({
    kind: "sprite-sheet", target: "character-sprites", path: "Assets/Sprites/critter_mole/mole_walk.png", sha256: sheet.sha256, bytes: sheet.bytes, mediaType: "image/png", baseSha256: null,
    sheet: { set: "critter_mole", clip: "mole_walk", ...GRID, ...grid }, ...extra
  });
  const propose = (item: unknown) => POST(EDITOR, { action: "propose", request: { title: "Mole walk", changes: [item] } });

  const good = await propose(change());
  assert.equal(good.status, 200, JSON.stringify(good.body));
  assert.equal(good.body.request.changes[0].sheet.frameCount, 4);
  assert.match((await propose(change({}, { columns: 5, frameCount: 5 }))).body.error, /needs 160 × 32 pixels, and the picture is 128 × 32/);
  assert.match((await propose(change({}, { set: "orc" }))).body.error, /"orc" is not one target/);
  assert.match((await propose(change({}, { frameCount: 9 }))).body.error, /frame count/);
  assert.match((await propose(change({}, { clip: "__proto__" }))).body.error, /clip id/);
  assert.match((await propose(change({ mediaType: "image/webp" }))).body.error, /PNG/);
  assert.match((await propose(change({ bytes: MAX_BLOB_BYTES + 1 }))).body.error, /must be sent in parts/);
  assert.match((await propose(change({ bytes: 3 * MAX_BLOB_BYTES + 1, parts: [sheet.sha256, sheet.sha256] }))).body.error, /cannot add up/);
  assert.match((await propose(change({ bytes: MAX_BLOB_BYTES + 1, parts: [sheet.sha256, "f".repeat(64)] }))).body.error, /Upload every part/);
});

test("an editor makes an art request and gets a link to the Cook Book's page; others cannot", async () => {
  const made = await makeRequest();
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const request = made.body.request as ArtRequest & { link: string };
  assert.equal(made.body.link, `https://cook.test/?artRequest=${request.id}`);
  assert.equal(request.state, "open");
  assert.equal(request.slots.length, 3);
  assert.equal(request.slots[0].delivery, null);

  assert.equal((await makeRequest(FREELANCER)).status, 403, "a freelancer only delivers");
  assert.equal((await makeRequest(VIEWER)).status, 403);
  const twice = await makeRequest(EDITOR, [
    { id: "s1", set: "gwen", clip: "wave", path: "Assets/a.png" },
    { id: "s2", set: "gwen", clip: "wave", path: "Assets/b.png" }
  ]);
  assert.match(twice.body.error, /asks for gwen\/wave twice/);
  const missingPicture = await makeRequest(EDITOR, [{ id: "s1", set: "gwen", clip: "wave", path: "Assets/a.png", reference: { sha256: "a".repeat(64), width: 4, height: 4 } }]);
  assert.match(missingPicture.body.error, /stand-in pictures/);

  const listed = await GET(VIEWER, { action: "artrequest.list" });
  assert.equal(listed.body.requests.length, 1);
  assert.equal(listed.body.requests[0].link, made.body.link);
  const one = await GET(FREELANCER, { action: "artrequest.get", id: request.id });
  assert.equal(one.body.request.title, "Whisker Wood critters");
  assert.deepEqual(one.body.catalogueTargets, ["character-sprites"]);
});

test("an artist delivers sheets, large ones in parts, and sends them to Workshop as change requests", async () => {
  const request = (await makeRequest()).body.request as ArtRequest;
  const small = await upload(FREELANCER, png(128, 32, 2));
  const preview = await upload(FREELANCER, png(32, 32, 3));
  const delivered = await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s1", file: small, sheet: GRID, preview: { sha256: preview.sha256 }, note: "first pass" });
  assert.equal(delivered.status, 200, JSON.stringify(delivered.body));
  assert.equal(delivered.body.request.revision, 2);
  const slot = delivered.body.request.slots[0];
  assert.deepEqual(slot.delivery.file, { sha256: small.sha256, bytes: small.bytes, mediaType: "image/png", width: 128, height: 32 });
  assert.equal(slot.delivery.uploadedBy.email, FREELANCER);
  assert.equal(slot.delivery.preview.width, 32);

  // A sheet over one blob arrives in parts, joined and checked here.
  const big = png(2048, 2048, 4, MAX_BLOB_BYTES + 1000);
  const parts = await uploadParts(FREELANCER, big);
  assert.equal(parts.parts.length, 2);
  const bigGrid = { frameWidth: 512, frameHeight: 512, columns: 4, rows: 4, frameCount: 16, fps: 12, loop: true };
  const wrongOrder = await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s2", file: { ...parts, parts: [...parts.parts].reverse() }, sheet: bigGrid });
  assert.match(wrongOrder.body.error, /do not join/);
  const bigDelivered = await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s2", file: parts, sheet: bigGrid });
  assert.equal(bigDelivered.status, 200, JSON.stringify(bigDelivered.body));
  assert.deepEqual(bigDelivered.body.request.slots[1].delivery.file.parts, parts.parts);

  const tooBig = await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s3", file: small, sheet: { ...GRID, columns: 5, frameCount: 5 } });
  assert.match(tooBig.body.error, /does not fit the picture/);
  assert.equal((await POST(VIEWER, { action: "artrequest.deliver", id: request.id, slot: "s3", file: small, sheet: GRID })).status, 403);
  assert.equal((await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s9", file: small, sheet: GRID })).status, 404);

  const sent = await POST(FREELANCER, { action: "artrequest.submit", id: request.id });
  assert.equal(sent.status, 200, JSON.stringify(sent.body));
  // Both mole clips are one set, so one change request.
  assert.equal(sent.body.changeRequests.length, 1);
  const change = sent.body.changeRequests[0];
  assert.equal(change.state, "pending");
  assert.equal(change.author.email, FREELANCER);
  assert.deepEqual(change.origin, { kind: "art-request", id: request.id, label: "Whisker Wood critters", field: "s1,s2" });
  assert.deepEqual(change.subject, { kind: "animation-set", id: "critter_mole" });
  assert.equal(change.changes.length, 2);
  assert.deepEqual(change.changes[0], {
    kind: "sprite-sheet", target: "character-sprites", path: "Assets/Sprites/critter_mole/mole_walk.png", sha256: small.sha256, bytes: small.bytes, mediaType: "image/png", baseSha256: null,
    sheet: { set: "critter_mole", clip: "mole_walk", ...GRID }
  });
  assert.deepEqual(change.changes[1].parts, parts.parts);
  const after = sent.body.request as ArtRequest;
  assert.equal(after.slots[0].delivery?.changeRequestId, change.id);
  assert.equal(after.slots[1].delivery?.changeRequestId, change.id);
  assert.equal(after.slots[2].delivery, null);

  assert.match((await POST(FREELANCER, { action: "artrequest.submit", id: request.id })).body.error, /nothing new to send/);
  assert.match((await POST(FREELANCER, { action: "artrequest.undeliver", id: request.id, slot: "s1" })).body.error, /already sent/);
  // Workshop sees it like any other change request.
  const listed = await GET(MAIN_ADMIN, { action: "list" });
  assert.equal(listed.body.requests[0].id, change.id);
});

test("sending needs Workshop to have published the sprite-sheet target", async () => {
  await store.putCatalogue(PROJECT, catalogue([TARGETS[0]]));
  const request = (await makeRequest()).body.request as ArtRequest;
  const small = await upload(FREELANCER, png(128, 32, 2));
  await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s1", file: small, sheet: GRID });
  const sent = await POST(FREELANCER, { action: "artrequest.submit", id: request.id });
  assert.equal(sent.status, 409);
  assert.match(sent.body.error, /publish the game's list again/);
});

test("the library lists deliveries and pictures sent on their own; removal is the uploader's or an editor's", async () => {
  const request = (await makeRequest()).body.request as ArtRequest;
  const small = await upload(FREELANCER, png(128, 32, 2));
  await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s3", file: small, sheet: GRID });
  const own = await upload(FREELANCER, png(64, 64, 5));
  const sentAlone = await POST(FREELANCER, { action: "asset.put", asset: { title: "Gwen idle (alt)", subject: { kind: "character", id: "gwen", name: "Gwen" }, file: own, sheet: { ...GRID, frameWidth: 16, frameHeight: 16 }, suggest: { set: "gwen", clip: "idle_alt" } } });
  assert.equal(sentAlone.status, 200, JSON.stringify(sentAlone.body));

  const library = await GET(VIEWER, { action: "assets" });
  assert.equal(library.body.assets.length, 2);
  const [newest, older] = library.body.assets;
  assert.equal(newest.id, sentAlone.body.asset.id);
  assert.deepEqual(newest.suggest, { set: "gwen", clip: "idle_alt" });
  assert.equal(older.id, `art:${request.id}:s3`);
  assert.deepEqual(older.request, { id: request.id, title: "Whisker Wood critters" });
  assert.deepEqual(older.suggest, { set: "gwen", clip: "wave" });
  assert.deepEqual(older.sheet, GRID);

  assert.equal((await POST(VIEWER, { action: "asset.put", asset: { title: "x", file: own } })).status, 403);
  assert.match((await POST(FREELANCER, { action: "asset.put", asset: { title: "x", file: own, sheet: { ...GRID, frameWidth: 100 } } })).body.error, /does not fit/);
  assert.equal((await POST(EDITOR, { action: "asset.remove", id: sentAlone.body.asset.id })).status, 200);
  assert.equal((await GET(VIEWER, { action: "assets" })).body.assets.length, 1);
});

test("a closed request takes no uploads, and only its maker or an editor closes it", async () => {
  const request = (await makeRequest()).body.request as ArtRequest;
  assert.equal((await POST(FREELANCER, { action: "artrequest.close", id: request.id })).status, 403);
  assert.equal((await POST(EDITOR, { action: "artrequest.close", id: request.id, ifRevision: 7 })).status, 409);
  const closed = await POST(EDITOR, { action: "artrequest.close", id: request.id, ifRevision: 1 });
  assert.equal(closed.body.request.state, "closed");
  assert.equal(closed.body.request.closedBy.email, EDITOR);
  const small = await upload(FREELANCER, png(128, 32, 2));
  const late = await POST(FREELANCER, { action: "artrequest.deliver", id: request.id, slot: "s1", file: small, sheet: GRID });
  assert.equal(late.status, 409);
  assert.match(late.body.error, /closed/);
});

test("the grid rules match Workshop's", () => {
  assert.equal(sheetGridProblem({ ...GRID }), "");
  assert.match(sheetGridProblem({ ...GRID, fps: 0 }), /speed/);
  assert.match(sheetGridProblem({ ...GRID, loop: "yes" }), /loop/);
  assert.match(sheetGridProblem({ ...GRID, columns: 1.5 }), /columns/);
  assert.match(sheetGridProblem({ ...GRID }, { width: 100, height: 32 }), /needs 128 × 32/);
});

test("the link points at the Cook Book's own address", () => {
  assert.equal(publicOrigin({ host: "localhost:5173" }), "http://localhost:5173");
  assert.equal(publicOrigin({ host: "internal", "x-forwarded-host": "tavern.example.com", "x-forwarded-proto": "https" }), "https://tavern.example.com");
  assert.equal(publicOrigin({ host: "evil.test/path" }), "");
  assert.equal(publicOrigin({ host: "a.test" }, "https://cook.example.com/"), "https://cook.example.com");
});

test("on Supabase, documents live in the sync table and every write is conditional", async () => {
  const rows: Array<Record<string, any>> = [];
  const calls: string[] = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method || "GET";
    calls.push(`${method} ${decodeURIComponent(url.search)}`);
    assert.ok(url.pathname.endsWith("/tavern_sync_documents"));
    const matches = (row: Record<string, any>) => [...url.searchParams.entries()].every(([name, value]) => {
      if (["select", "order", "limit", "on_conflict"].includes(name)) return true;
      if (name === "payload->>revision") return String(row.payload.revision) === value.slice(3);
      if (value.startsWith("eq.")) return String(row[name]) === value.slice(3);
      if (value.startsWith("like.")) return new RegExp(`^${value.slice(5).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`).test(String(row[name]));
      throw new Error(`unknown filter ${name}=${value}`);
    });
    if (method === "GET") return jsonResponse(200, rows.filter(matches).sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))));
    if (method === "POST") {
      const made = [];
      for (const row of JSON.parse(String(init?.body))) {
        if (rows.some((other) => other.scope === row.scope && other.document_key === row.document_key)) continue;
        rows.push(row);
        made.push({ document_key: row.document_key });
      }
      return jsonResponse(201, made);
    }
    const found = rows.filter(matches);
    found.forEach((row) => Object.assign(row, JSON.parse(String(init?.body))));
    return jsonResponse(200, found.map((row) => ({ document_key: row.document_key })));
  }) as typeof fetch;
  const supa = createSupabaseChangeStore({ restBaseUrl: () => "https://supabase.test/rest/v1", headers: () => ({ apikey: "k" }), fetch: fakeFetch, documentsTable: () => "tavern_sync_documents" });
  const doc = { id: "ar_test0000000000000001", revision: 1, updatedAt: "2026-12-08T09:00:00.000Z", title: "a" };
  assert.equal(await supa.putDocument(PROJECT, "art-requests", doc, null), true);
  assert.equal(await supa.putDocument(PROJECT, "art-requests", doc, null), false, "an id is made once");
  assert.equal(rows[0].scope, "settings");
  assert.equal(rows[0].document_key, documentKey("art-requests", PROJECT, doc.id));
  assert.equal(await supa.putDocument(PROJECT, "art-requests", { ...doc, revision: 2, title: "b" }, 5), false, "a stale revision writes nothing");
  assert.equal(await supa.putDocument(PROJECT, "art-requests", { ...doc, revision: 2, title: "b" }, 1), true);
  assert.equal((await supa.getDocument<typeof doc>(PROJECT, "art-requests", doc.id))?.title, "b");
  assert.equal((await supa.listDocuments(PROJECT, "art-requests", 10)).length, 1);
  assert.equal((await supa.listDocuments(PROJECT, "assets", 10)).length, 0, "collections do not mix");
  assert.ok(calls.some((call) => call.includes("document_key=like.art-requests:tales-of-the-tavern:*")));
});
