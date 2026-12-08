// End-to-end check of art requests: the Cook Book's real /api/changes code on a local HTTP port
// with a folder store, and STL Workshop's real Project Inbox (project-system/change-inbox.cjs) on
// a COPY of the game project. Nothing is sent to the deployed Cook Book or to Supabase, and the
// game project itself is only read (its character document's hash is checked at the end).
//
//   node --import tsx scripts/art-requests-e2e.ts [--project "<game folder>"] [--engine "<engine folder>"]
//
// It plays the whole round: Workshop publishes the list and makes an art request; an artist (a
// freelancer) uploads two sheets, one large enough to travel in parts, and sends them; Workshop
// sees the change requests, the owner accepts them, Workshop writes the sheets and the clips,
// undoes one, and imports a picture sent to the library into a new clip.

import { createHash } from "node:crypto";
import { promises as fs, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import http from "node:http";
import path from "node:path";
import { handleChangesRequest } from "../server/changeRequests.js";
import { createFileChangeStore } from "../server/changeStoreFile.js";
import type { TeamAuthorizer } from "../server/teamAccess.js";

const argument = (name: string, fallback: string) => {
  const index = process.argv.indexOf(name);
  return index > 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
};
const here = path.dirname(fileURLToPath(import.meta.url));
const engine = path.resolve(argument("--engine", path.join(here, "..", "..", "STL Engine")));
const game = path.resolve(argument("--project", path.join(here, "..", "..", "Tales of the Tavern")));
const require = createRequire(import.meta.url);
const inbox = require(path.join(engine, "project-system", "change-inbox.cjs"));
const { runDir } = require(path.join(engine, "scripts", "test-runs.cjs"));
const { png } = require(path.join(engine, "tests", "helpers", "change-source.cjs"));

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const results: string[] = [];
function check(ok: unknown, what: string) {
  if (!ok) throw new Error(`FAILED: ${what}`);
  results.push(`ok  ${what}`);
  console.log(`ok  ${what}`);
}

const SOURCE_ID = "tavern-cook-book";
const MANIFEST = "stl.project.json";
const DOCUMENT = "Characters/source.json";
// Only what the round reads: the manifest, the characters, the sheets of the sets it lists, the items.
const COPY = [MANIFEST, "Characters", "Assets/Characters/Gwen", "Assets/Wildlife", "Assets/Enemies", "Assets/Gameplay/TalesOfTheTavern", "Assets/UI/icons/items"];

async function main() {
  const run = runDir(path.basename(game), "Art-Requests-E2E");
  const copy = path.join(run, "project");
  const storeDir = path.join(run, "cook-book-store");
  await fs.rm(run, { recursive: true, force: true });
  for (const item of COPY) {
    const from = path.join(game, item);
    try { await fs.cp(from, path.join(copy, item), { recursive: true }); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  }
  const gameDocHash = sha(readFileSync(path.join(game, DOCUMENT)));
  console.log(`copy: ${copy}`);

  // The Cook Book: its real request handler, a folder store, and two people.
  const people: Record<string, { email: string; name: string; role: "admin" | "freelancer" }> = {
    "owner-token": { email: "owner@studio.test", name: "Owner", role: "admin" },
    "artist-token": { email: "artist@studio.test", name: "Art Director", role: "freelancer" }
  };
  const authorize: TeamAuthorizer = async (headers) => {
    const token = String(headers.authorization || "").replace(/^Bearer\s+/i, "");
    const person = people[token];
    return person ? { ok: true, ...person, accountId: "" } : { ok: false, status: 401, error: "Sign in." };
  };
  const store = createFileChangeStore(storeDir);
  const server = http.createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    const result = await handleChangesRequest({ method: request.method || "GET", url: request.url, headers: request.headers, body }, { store, authorize, projects: ["tales-of-the-tavern"] });
    response.statusCode = result.status;
    for (const [name, value] of Object.entries(result.headers || {})) response.setHeader(name, value);
    if (result.raw) response.end(result.raw);
    else { response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify(result.body)); }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  const api = `http://127.0.0.1:${port}/api/changes`;

  try {
    // Workshop, signed in as the owner, on the copy (its manifest points at the local Cook Book).
    const manifestPath = path.join(copy, MANIFEST);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8").replace(/^﻿/, ""));
    const declared = manifest.editor.changeSources.find((source: { id: string }) => source.id === SOURCE_ID);
    declared.url = api;
    check(declared.targets.some((target: { kind: string }) => target.kind === "sprite-sheet"), "the game declares a sprite-sheet target");
    const box = inbox.createInbox({ projectRoot: copy, manifest, clientFor: (source: unknown) => inbox.createClient(source, { token: "owner-token" }) });
    await box.refresh();
    const state = box.state().sources[0];
    check(state.sprites && state.features.includes("art-requests") && state.features.includes("assets"), "Workshop sees the library and art requests (features)");

    const { sets } = box.sheetSets(SOURCE_ID);
    check(sets.length >= 20 && sets.some((set: { id: string }) => set.id === "gwen"), `the project's ${sets.length} animation sets are offered`);

    const made = await box.createArtRequest(SOURCE_ID, {
      title: "Whisker Wood village critters",
      brief: "Tiny creatures that run around the village. Keep the stand-ins' scale.",
      dueDate: "2026-12-20",
      slots: [
        { set: "gwen", clip: "gwen_idle", note: "Same pose, new outfit" },
        { set: "rig_deer", clip: "rig_deer_walk" },
        { set: "chicken", clip: "chicken_scurry", note: "New: a quick scurry" }
      ]
    });
    check(made.link === `http://127.0.0.1:${port}/?artRequest=${made.request.id}`, `the art request has its page link (${made.link})`);
    check(made.catalogue === "published", "making it published the sprite-sheet target to the Cook Book");
    const [idleSlot, deerSlot, newSlot] = made.request.slots;
    check(idleSlot.path === "Assets/Sprites/gwen/gwen_idle.png" && idleSlot.want.frameWidth === 279, "Gwen's idle slot says where it goes and how it plays now");
    check(deerSlot.kind === "rig" && newSlot.kind === "new", "a rig clip and a new clip can be asked for");

    // The artist, on the request's page: upload, deliver, send (the same calls ArtRequestPage makes).
    const artist = async (body: Record<string, unknown>) => {
      const response = await fetch(api, { method: "POST", headers: { authorization: "Bearer artist-token", "content-type": "application/json" }, body: JSON.stringify({ project: "tales-of-the-tavern", ...body }) });
      const answer = await response.json() as Record<string, any>;
      if (!answer.ok) throw new Error(`${body.action}: ${answer.error}`);
      return answer;
    };
    const page = await (await fetch(`${api}?action=artrequest.get&project=tales-of-the-tavern&id=${made.request.id}`, { headers: { authorization: "Bearer artist-token" } })).json() as Record<string, any>;
    check(page.ok && page.request.slots.length === 3 && page.catalogueTargets.includes("character-sprites"), "the artist's page opens the request and can send");

    const idleSheet: Buffer = png(279 * 4, 704 * 2, 0, false, (x: number, y: number) => [x % 255, y % 255, 120, 255]);
    await artist({ action: "blob.put", sha256: sha(idleSheet), mediaType: "image/png", base64: idleSheet.toString("base64") });
    await artist({ action: "artrequest.deliver", id: made.request.id, slot: idleSlot.id, file: { sha256: sha(idleSheet), bytes: idleSheet.length }, sheet: { frameWidth: 279, frameHeight: 704, columns: 4, rows: 2, frameCount: 8, fps: 10, loop: true } });

    const deerSheet: Buffer = png(1024, 1024, 0, true); // noise: about 4 MB, so it travels in parts
    const part = 3 * 1024 * 1024;
    const parts: string[] = [];
    for (let start = 0; start < deerSheet.length; start += part) {
      const piece = deerSheet.subarray(start, start + part);
      await artist({ action: "blob.put", sha256: sha(piece), mediaType: "application/octet-stream", base64: piece.toString("base64") });
      parts.push(sha(piece));
    }
    check(parts.length === 2, `the deer sheet (${(deerSheet.length / 1048576).toFixed(1)} MB) went up in ${parts.length} parts`);
    await artist({ action: "artrequest.deliver", id: made.request.id, slot: deerSlot.id, file: { sha256: sha(deerSheet), bytes: deerSheet.length, parts }, sheet: { frameWidth: 256, frameHeight: 256, columns: 4, rows: 4, frameCount: 16, fps: 12, loop: true } });
    const sent = await artist({ action: "artrequest.submit", id: made.request.id });
    check(sent.changeRequests.length === 2, "sending made one change request per animation set");

    // Back in Workshop: the requests arrive like any other game change; the owner accepts them.
    await box.refresh();
    const pending = box.state().sources[0].requests.filter((item: { request: { state: string } }) => item.request.state === "pending");
    check(pending.length === 2, "Workshop's inbox shows the two sprite-sheet requests");
    const review = pending.map((item: { review: any }) => item.review);
    check(review.every((item: any) => item && !item.error), "both pass Workshop's review");
    const docBefore = readFileSync(path.join(copy, DOCUMENT));
    for (const item of pending) await box.accept(SOURCE_ID, item.request.id);
    await box.refresh();
    // Finished requests leave Workshop's inbox; the Cook Book's own list shows how they ended.
    const listed = await (await fetch(`${api}?action=list&project=tales-of-the-tavern`, { headers: { authorization: "Bearer artist-token" } })).json() as Record<string, any>;
    check(box.state().sources[0].requests.length === 0 && listed.requests.filter((item: { state: string }) => item.state === "applied").length === 2,
      "accepting applied both, and the Cook Book shows them applied");

    const docText = readFileSync(path.join(copy, DOCUMENT), "utf8");
    const doc = JSON.parse(docText.replace(/^﻿/, ""));
    const idle = doc.animationSets.gwen.animations.gwen_idle;
    check(idle.src === "Assets/Sprites/gwen/gwen_idle.png" && idle.columns === 4 && idle.frameCount === 8 && idle.fps === 10, "Gwen's idle clip now plays the new sheet");
    check(sha(readFileSync(path.join(copy, "Assets/Sprites/gwen/gwen_idle.png"))) === sha(idleSheet), "the sheet was written where the slot said");
    const deer = doc.animationSets.rig_deer.animations.rig_deer_walk;
    check(deer.src && !deer.rig && deer.frameCount === 16, "the deer's walk changed from a rig clip to the delivered sheet");
    check(sha(readFileSync(path.join(copy, deer.src))) === sha(deerSheet), "the sheet sent in parts was joined back exactly");
    check(docText.includes("\r\n") === docBefore.toString("utf8").includes("\r\n"), "the character document kept its line endings");
    const untouched = Object.keys(doc.animationSets).length === Object.keys(JSON.parse(docBefore.toString("utf8").replace(/^﻿/, "")).animationSets).length;
    check(untouched, "no animation set was added or lost");

    // The library: a picture sent on its own, imported by hand into a new clip.
    const lone: Buffer = png(96 * 6, 96, 0, false, (x: number) => [200, (x * 3) % 255, 60, 255]);
    await artist({ action: "blob.put", sha256: sha(lone), mediaType: "image/png", base64: lone.toString("base64") });
    await artist({ action: "asset.put", asset: { title: "Chick hop", file: { sha256: sha(lone), bytes: lone.length }, sheet: { frameWidth: 96, frameHeight: 96, columns: 6, rows: 1, frameCount: 6, fps: 12, loop: true }, suggest: { set: "rig_chick", clip: "chick_hop" } } });
    const { assets } = await box.library(SOURCE_ID);
    check(assets.length === 3, "the library lists the two deliveries and the lone picture");
    const asset = assets.find((item: { title: string }) => item.title === "Chick hop");
    const imported = await box.importAsset(SOURCE_ID, { assetId: asset.id, set: "rig_chick", clip: "chick_hop", frameWidth: 96, frameHeight: 96, columns: 6, rows: 1, frameCount: 6, fps: 12, loop: true });
    const afterImport = JSON.parse(readFileSync(path.join(copy, DOCUMENT), "utf8").replace(/^﻿/, ""));
    check(imported.path === "Assets/Sprites/rig_chick/chick_hop.png" && afterImport.animationSets.rig_chick.animations.chick_hop?.frameCount === 6, "importing from the library added the clip");

    await box.undo(imported.journalId);
    const afterUndo = JSON.parse(readFileSync(path.join(copy, DOCUMENT), "utf8").replace(/^﻿/, ""));
    check(!afterUndo.animationSets.rig_chick.animations.chick_hop, "undo took the imported clip back out");

    check(sha(readFileSync(path.join(game, DOCUMENT))) === gameDocHash, "the game project itself was not written");
  } finally {
    server.close();
  }
  await fs.writeFile(path.join(run, "results.txt"), results.join("\n") + "\n");
  console.log(`\n${results.length} checks passed. Results: ${path.join(run, "results.txt")}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exitCode = 1;
});
