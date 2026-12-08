import { test } from "node:test";
import assert from "node:assert/strict";
import {
  artRequestIdFromLocation,
  guessSheetGrid,
  matchFilesToSlots,
  readArtRequest,
  sheetGridProblem,
  uploadSheet
} from "../src/utils/artRequests.ts";
import { BLOB_UPLOAD_MAX_BYTES, readCatalogue, sha256Hex } from "../src/utils/gameChanges.ts";

const SLOTS = [
  { id: "s1", set: "critter_mole", clip: "mole_walk", label: "Mole · Walk" },
  { id: "s2", set: "critter_mole", clip: "mole_idle", label: "Mole · Idle" },
  { id: "s3", set: "gwen", clip: "wave", label: "Gwen · Wave" },
  { id: "s4", set: "critter_frog", clip: "walk", label: "Frog · Walk" },
  { id: "s5", set: "critter_newt", clip: "walk", label: "Newt · Walk" }
];

test("dropped files find their clip by name", () => {
  const matched = matchFilesToSlots(
    ["mole_walk.png", "Mole Idle v2.png", "GwenWave.png", "frog-walk.png", "walk.png", "unrelated.png"],
    SLOTS
  );
  assert.equal(matched.get("mole_walk.png"), "s1");
  assert.equal(matched.get("Mole Idle v2.png"), "s2");
  assert.equal(matched.get("GwenWave.png"), "s3");
  assert.equal(matched.get("frog-walk.png"), "s4", "the set's name breaks the tie between two walks");
  assert.equal(matched.has("walk.png"), false, "two clips fit equally well: the artist chooses");
  assert.equal(matched.has("unrelated.png"), false);
});

test("each clip takes one file, the best named one", () => {
  const matched = matchFilesToSlots(["mole_walk_old_try.png", "mole_walk.png"], SLOTS);
  assert.equal(matched.get("mole_walk.png"), "s1");
  assert.equal(matched.has("mole_walk_old_try.png"), false);
});

test("the grid is guessed from the clip's frame size, else square frames", () => {
  const want = { frameWidth: 32, frameHeight: 32, columns: 4, rows: 1, frameCount: 3, fps: 6, loop: true };
  assert.deepEqual(guessSheetGrid(128, 32, want), { frameWidth: 32, frameHeight: 32, columns: 4, rows: 1, frameCount: 3, fps: 6, loop: true });
  assert.deepEqual(guessSheetGrid(256, 64, want), { frameWidth: 32, frameHeight: 32, columns: 8, rows: 2, frameCount: 16, fps: 6, loop: true });
  const none = { frameWidth: null, frameHeight: null, columns: null, rows: null, frameCount: null, fps: null, loop: null };
  assert.deepEqual(guessSheetGrid(480, 80, none), { frameWidth: 80, frameHeight: 80, columns: 6, rows: 1, frameCount: 6, fps: 8, loop: true });
  assert.deepEqual(guessSheetGrid(100, 70, none), { frameWidth: 100, frameHeight: 70, columns: 1, rows: 1, frameCount: 1, fps: 8, loop: true });
  assert.equal(sheetGridProblem(guessSheetGrid(480, 80, none), { width: 480, height: 80 }), "");
  assert.match(sheetGridProblem({ frameWidth: 90, frameHeight: 80, columns: 6, rows: 1, frameCount: 6, fps: 8, loop: true }, { width: 480, height: 80 }), /need 540 × 80/);
});

function png(width: number, height: number, fill: number): Uint8Array {
  const bytes = new Uint8Array(33 + fill);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([73, 72, 68, 82], 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  for (let index = 33; index < bytes.length; index += 1) bytes[index] = index % 251;
  return bytes;
}

test("a large sheet is uploaded in parts of 3 MB, skipping what is stored", async () => {
  const sheet = png(2048, 2048, BLOB_UPLOAD_MAX_BYTES * 2 + 10);
  const stored = new Set<string>();
  const sent: Array<{ sha256: string; mediaType: string }> = [];
  const client = {
    async blobHas(hashes: string[]) { return hashes.filter((hash) => !stored.has(hash)); },
    async blobPut(input: { sha256: string; mediaType: string; base64: string }) {
      stored.add(input.sha256);
      sent.push({ sha256: input.sha256, mediaType: input.mediaType });
      return { sha256: input.sha256, bytes: 0, existed: false };
    }
  };
  const file = await uploadSheet(client, sheet);
  assert.equal(file.sha256, await sha256Hex(sheet));
  assert.equal(file.parts?.length, 3);
  assert.deepEqual(sent.map((item) => item.mediaType), ["application/octet-stream", "application/octet-stream", "application/octet-stream"]);
  assert.equal(file.width, 2048);
  sent.length = 0;
  await uploadSheet(client, sheet);
  assert.equal(sent.length, 0, "nothing is sent twice");

  const small = await uploadSheet(client, png(64, 16, 20));
  assert.equal(small.parts, undefined);
  assert.equal(sent[0].mediaType, "image/png");
  await assert.rejects(uploadSheet(client, new Uint8Array([1, 2, 3])), /PNG/);
});

test("an art request is read defensively", () => {
  const request = readArtRequest({
    id: "ar_test0000000000000001",
    state: "open",
    title: "Critters",
    slots: [
      { id: "s1", set: "critter_mole", clip: "mole_walk", want: { frameWidth: 32, fps: 6 }, delivery: { file: { sha256: "a".repeat(64), bytes: 10, width: 128, height: 32 }, sheet: { frameWidth: 32, frameHeight: 32, columns: 4, rows: 1, frameCount: 4, fps: 8, loop: true }, uploadedBy: { email: "A@B.test" } } },
      { id: "s2", set: "", clip: "x" },
      "nonsense"
    ]
  });
  assert.ok(request);
  assert.equal(request.slots.length, 1);
  assert.equal(request.slots[0].want.frameHeight, null);
  assert.equal(request.slots[0].delivery?.uploadedBy.email, "a@b.test");
  assert.equal(readArtRequest({ title: "no id" }), null);
});

test("the page's link is only taken in its own shape", () => {
  assert.equal(artRequestIdFromLocation("?artRequest=ar_test0000000000000001"), "ar_test0000000000000001");
  assert.equal(artRequestIdFromLocation("?artRequest=../../x"), "");
  assert.equal(artRequestIdFromLocation("?assignment=a1"), "");
});

test("animation sets in the published list are kept apart from game items", () => {
  const catalogue = readCatalogue({
    targets: [{ id: "character-sprites", kind: "sprite-sheet", match: "Assets/**/*.png", document: "Characters/source.json" }],
    entries: [
      { kind: "item", id: "sickle", label: "Sickle" },
      { kind: "animation-set", id: "gwen", label: "Gwen", clips: [{ id: "idle", name: "Idle", kind: "sheet" }] }
    ]
  });
  assert.deepEqual(catalogue?.entries.map((entry) => entry.id), ["sickle"]);
  assert.deepEqual(catalogue?.animationSets, [{ id: "gwen", label: "Gwen", clips: [{ id: "idle", name: "Idle", kind: "sheet" }] }]);
  assert.equal(catalogue?.targets[0].kind, "sprite-sheet");
});
