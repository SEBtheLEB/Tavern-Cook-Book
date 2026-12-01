import { test } from "node:test";
import assert from "node:assert/strict";
import {
  announceLocalEntryChanges,
  buildIconChange,
  buildTextChange,
  bytesToBase64,
  changeActionsFor,
  changeAlreadyWaiting,
  changeSection,
  classifyGameChangesError,
  compareEntryWithGame,
  countWaitingChanges,
  createGameChangesClient,
  describeChangeState,
  describeHistoryEvent,
  diffLinkedEntries,
  entryGameDescription,
  findCatalogueEntry,
  fitWithin,
  GAME_PROJECT_ID,
  GameChangesError,
  gameLinkFor,
  globMatches,
  groupChangeRequests,
  historyEventNote,
  iconLimitsForTarget,
  isItemLikeEntry,
  isSafeProjectPath,
  isValueRemembered,
  normalizeGameLink,
  planEntryProposals,
  pngFitsLimits,
  readCatalogue,
  readChangeRequest,
  readPngSize,
  rememberValue,
  searchCatalogue,
  sha256Hex,
  subscribeLinkedEntryEdits,
  suggestCatalogueEntry,
  type Catalogue,
  type ChangeRequest
} from "../src/utils/gameChanges.ts";
import { projectPathProblem } from "../server/changeRequests.js";
import { normalizeEntry } from "../src/utils/entries.ts";

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const SHA_C = "c".repeat(64);

const catalogue = readCatalogue({
  format: "stl.change-catalogue/1",
  project: GAME_PROJECT_ID,
  publishedAt: "2026-11-30T10:00:00.000Z",
  publishedBy: { email: "owner@example.com", name: "Owner" },
  targets: [
    { id: "item-icons", kind: "file", match: "Assets/UI/icons/items/*.png", mediaType: "image/png", maxBytes: 2097152, image: { maxWidth: 512, maxHeight: 512 } },
    { id: "item-text", kind: "json-fields", match: "Assets/Gameplay/TalesOfTheTavern/*.item.json", fields: ["name", "description"] }
  ],
  entries: [
    {
      kind: "item",
      id: "makeshift_sickle",
      label: "Makeshift sickle",
      fields: { name: "Makeshift sickle", description: "A crude blade for cutting herbs.", category: "Tool", type: "tool" },
      document: { path: "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json", sha256: SHA_C },
      files: { icon: { path: "Assets/UI/icons/items/MakeshiftSickle.png", sha256: SHA_A, bytes: 48213, mediaType: "image/png", width: 256, height: 256 } }
    },
    {
      kind: "item",
      id: "boga_root",
      label: "Boga Root",
      fields: { name: "Boga Root", description: "Earthy and filling.", category: "Ingredient" },
      document: { path: "Assets/Gameplay/TalesOfTheTavern/boga_root.item.json", sha256: SHA_C },
      files: {}
    },
    { kind: "item", id: "", label: "No id is dropped" }
  ]
}) as Catalogue;

const sickle = catalogue.entries[0];

const loreEntry = (patch: Record<string, unknown> = {}) => normalizeEntry({
  id: "entry-sickle",
  title: "Makeshift Sickle",
  category: "Food & Inventory",
  type: "Tool",
  summary: "A crude blade for cutting herbs.",
  media: { iconImage: "https://drive.google.com/thumbnail?id=FILE1&sz=w1000", galleryImages: [], videoLinks: [], uploadedVideos: [] },
  gameLink: gameLinkFor(sickle),
  ...patch
});

const request = (patch: Partial<ChangeRequest> & Record<string, unknown> = {}) => readChangeRequest({
  format: "stl.change-request/1",
  id: "cr_01HZX0000000000000000000AA",
  project: GAME_PROJECT_ID,
  revision: 1,
  state: "pending",
  title: "Makeshift Sickle icon",
  summary: "New icon",
  origin: { kind: "entry", id: "entry-sickle", label: "Makeshift Sickle", field: "iconImage" },
  subject: { kind: "item", id: "makeshift_sickle" },
  changes: [
    { kind: "file", target: "item-icons", path: "Assets/UI/icons/items/MakeshiftSickle.png", sha256: SHA_B, bytes: 100, mediaType: "image/png", baseSha256: SHA_A }
  ],
  author: { email: "Art@Example.com", name: "Art Director", accountId: "" },
  createdAt: "2026-12-01T09:00:00.000Z",
  updatedAt: "2026-12-01T09:00:00.000Z",
  decision: null,
  applied: null,
  history: [{ at: "2026-12-01T09:00:00.000Z", by: { email: "art@example.com", name: "Art Director" }, event: "proposed", note: "" }],
  ...patch
}) as ChangeRequest;

test("the catalogue and requests are read defensively", () => {
  assert.equal(catalogue.entries.length, 2);
  assert.equal(catalogue.targets.length, 2);
  assert.equal(readCatalogue(null), null);
  assert.equal(readChangeRequest({ id: "x", state: "exploded" }), null);
  assert.equal(request().author.email, "art@example.com");
  assert.equal(request({ changes: [{ kind: "shell", path: "x" }, null] }).changes.length, 0);
});

test("a game link is normalised and survives entry normalisation", () => {
  assert.deepEqual(normalizeGameLink({ project: " tales-of-the-tavern ", kind: "item", id: "x", label: "X", extra: true }), {
    project: "tales-of-the-tavern", kind: "item", id: "x", label: "X"
  });
  assert.equal(normalizeGameLink({ project: "p", kind: "item" }), undefined);
  assert.equal(normalizeGameLink("makeshift_sickle"), undefined);
  assert.deepEqual(loreEntry().gameLink, { project: GAME_PROJECT_ID, kind: "item", id: "makeshift_sickle", label: "Makeshift sickle" });
  assert.equal("gameLink" in normalizeEntry({ title: "Unlinked" }), false);
  assert.equal("gameLink" in normalizeEntry({ ...loreEntry(), gameLink: undefined }), false);
  assert.equal(findCatalogueEntry(catalogue, loreEntry().gameLink)?.id, "makeshift_sickle");
  assert.equal(findCatalogueEntry(catalogue, { project: GAME_PROJECT_ID, kind: "item", id: "gone" }), null);
});

test("item-like entries are the ones offered a game link", () => {
  assert.equal(isItemLikeEntry({ category: "Food & Inventory", type: "Ingredient" }), true);
  assert.equal(isItemLikeEntry({ category: "Story", type: "Artifact" }), true);
  assert.equal(isItemLikeEntry({ category: "Gameplay Systems", type: "Crafted Tool" }), true);
  assert.equal(isItemLikeEntry({ category: "Characters", type: "Sentient Artifact Character" }), false);
  assert.equal(isItemLikeEntry({ category: "Food & Inventory", type: "Recipe System" }), false);
  assert.equal(isItemLikeEntry({ category: "Story", type: "Timeline Event" }), false);
});

test("the best-guess suggestion matches by name and stays quiet when unsure", () => {
  assert.equal(suggestCatalogueEntry("Makeshift Sickle", catalogue.entries)?.id, "makeshift_sickle");
  assert.equal(suggestCatalogueEntry("makeshift-sickles", catalogue.entries)?.id, "makeshift_sickle");
  assert.equal(suggestCatalogueEntry("Boga Roots", catalogue.entries)?.id, "boga_root");
  assert.equal(suggestCatalogueEntry("Dragon Knife", catalogue.entries), null);
  assert.equal(suggestCatalogueEntry("Sickle of the Moon Court", catalogue.entries), null);
  assert.equal(suggestCatalogueEntry("", catalogue.entries), null);
  assert.deepEqual(searchCatalogue(catalogue.entries, "").map((entry) => entry.id), ["boga_root", "makeshift_sickle"]);
  assert.deepEqual(searchCatalogue(catalogue.entries, "sick").map((entry) => entry.id), ["makeshift_sickle"]);
  assert.deepEqual(searchCatalogue(catalogue.entries, "ingredient").map((entry) => entry.id), ["boga_root"]);
  assert.deepEqual(searchCatalogue(catalogue.entries, "zzz"), []);
});

test("path rules and globs follow the contract", () => {
  const good = [
    "Assets/UI/icons/items/A.png",
    "a.json",
    "Assets/UI/icons/items/MakeshiftSickle.png",
    "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json",
    "Assets/My Icons/Makeshift Sickle (v2).png",
    "Assets/UI/icons/items/Iron-Sickle_02+glow.png",
    "Assets/Console/Nullifier.png",
    "Assets/UI/icons/items/COM10.png"
  ];
  const bad = [
    "", "/abs/a.png", "C:/a.png", "Assets/../x.png", "Assets\\a.png", "Assets//a.png", ".stl/inbox/x", ".git/config", "node_modules/a", "Builds/a.png", "./a",
    "Assets/.git/config", "Assets/Builds/a.png", "Assets/trailing./a.png", "Assets/ lead/a.png", "Assets/a.png:stream", "Assets/nul\u0000byte.png",
    // What the backend refuses since the path rules were narrowed: short names, device names, the project file, anything not plain ASCII.
    "Assets/UI/icons/items/MAKESH~1.png", "~/a.png",
    "Assets/NUL", "Assets/nul.png", "Assets/Con.item.json", "aux/a.png", "Assets/COM1.png", "Assets/lpt9.tar.gz", "Assets/NUL .png",
    "stl.project.json", "Assets/Deep/STL.Project.JSON",
    "Assets/UI\u2215icons/a.png", "Assets/\uff0e\uff0e/a.png", "Assets/Caf\u00e9.png", "Assets/A&B.png", "Assets/[A].png", "Assets/*.png"
  ];
  for (const path of good) assert.equal(isSafeProjectPath(path), true, path);
  for (const path of bad) assert.equal(isSafeProjectPath(path), false, path);
  // The app and the backend agree on every one of them, so the app never builds a change the backend refuses.
  for (const path of [...good, ...bad]) assert.equal(isSafeProjectPath(path), projectPathProblem(path) === "", path);
  assert.equal(globMatches("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/Sickle.png"), true);
  assert.equal(globMatches("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/sub/Sickle.png"), false);
  assert.equal(globMatches("Assets/UI/icons/items/*.png", "Assets/UI/icons/items/Sickle.png.exe"), false);
  assert.equal(globMatches("Assets/**/*.png", "Assets/UI/icons/items/Sickle.png"), true);
  assert.equal(globMatches("Assets/**/*.png", "Assets/Sickle.png"), true);
  assert.equal(globMatches("Assets/Gameplay/*.item.json", "Assets/Gameplay/xitemyjson"), false);
});

test("icon sizing fits inside the target, keeps the aspect ratio and never upscales", () => {
  assert.deepEqual(fitWithin(1024, 1024, 256, 256), { width: 256, height: 256, scale: 0.25 });
  const wide = fitWithin(1000, 500, 256, 256);
  assert.deepEqual([wide.width, wide.height], [256, 128]);
  const tall = fitWithin(300, 900, 512, 256);
  assert.deepEqual([tall.width, tall.height], [85, 256]);
  assert.deepEqual(fitWithin(64, 48, 256, 256), { width: 64, height: 48, scale: 1 });
  const sliver = fitWithin(4000, 2, 256, 256);
  assert.deepEqual([sliver.width, sliver.height], [256, 1]);
  assert.deepEqual(iconLimitsForTarget(catalogue.targets[0]), { maxWidth: 512, maxHeight: 512, maxBytes: 2097152 });
  assert.deepEqual(iconLimitsForTarget(null), { maxWidth: 256, maxHeight: 256, maxBytes: 3 * 1024 * 1024 });
  assert.equal(iconLimitsForTarget({ id: "t", kind: "file", match: "*", maxBytes: 50_000_000 }).maxBytes, 3 * 1024 * 1024);
});

test("a PNG header gives its size, and a PNG that already fits is kept as it is", () => {
  const png = new Uint8Array(40);
  png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(png.buffer).setUint32(16, 128);
  new DataView(png.buffer).setUint32(20, 96);
  assert.deepEqual(readPngSize(png), { width: 128, height: 96 });
  assert.equal(readPngSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), null);
  assert.equal(readPngSize(new Uint8Array(40)), null);
  assert.equal(pngFitsLimits(png, { maxWidth: 256, maxHeight: 256, maxBytes: 1000 }), true);
  assert.equal(pngFitsLimits(png, { maxWidth: 100, maxHeight: 256, maxBytes: 1000 }), false);
  assert.equal(pngFitsLimits(png, { maxWidth: 256, maxHeight: 256, maxBytes: 10 }), false);
});

test("hashing and base64 match known values", async () => {
  assert.equal(await sha256Hex(new TextEncoder().encode("abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  assert.equal(bytesToBase64(new TextEncoder().encode("Tavern")), "VGF2ZXJu");
  const big = new Uint8Array(100_000).fill(7);
  assert.equal(Buffer.from(bytesToBase64(big), "base64").length, big.length);
});

test("comparing a linked entry with the game finds what differs", () => {
  const diff = compareEntryWithGame(loreEntry(), sickle, catalogue.targets);
  assert.equal(diff.name.differs, true);
  assert.equal(diff.name.current, "Makeshift sickle");
  assert.equal(diff.name.proposed, "Makeshift Sickle");
  assert.equal(diff.description.differs, false);
  assert.equal(diff.icon.blocked, "");
  assert.equal(diff.icon.current?.sha256, SHA_A);
  assert.deepEqual(diff.icon.limits, { maxWidth: 512, maxHeight: 512, maxBytes: 2097152 });

  const rich = loreEntry({ publicDescription: "<p>A <strong>sharp</strong> little blade.</p>" });
  assert.deepEqual(entryGameDescription(rich), { field: "publicDescription", label: "Public Description", text: "A sharp little blade." });
  assert.equal(compareEntryWithGame(rich, sickle, catalogue.targets).description.proposed, "A sharp little blade.");

  const empty = compareEntryWithGame(loreEntry({ summary: "" }), sickle, catalogue.targets);
  assert.equal(empty.description.differs, false, "an empty Cook Book description never blanks the game's text");
  assert.ok(empty.description.blocked);

  const noIconFile = compareEntryWithGame(loreEntry(), catalogue.entries[1], catalogue.targets);
  assert.ok(noIconFile.icon.blocked);
  const noTargets = compareEntryWithGame(loreEntry(), sickle, []);
  assert.ok(noTargets.icon.blocked);
  assert.equal(noTargets.name.differs, false);
});

test("an icon change targets the catalogue file with its base hash", () => {
  assert.deepEqual(buildIconChange(sickle, catalogue.targets, { sha256: SHA_B.toUpperCase(), bytes: 5120 }), {
    kind: "file",
    target: "item-icons",
    path: "Assets/UI/icons/items/MakeshiftSickle.png",
    sha256: SHA_B,
    bytes: 5120,
    mediaType: "image/png",
    baseSha256: SHA_A
  });
  assert.equal(buildIconChange(sickle, catalogue.targets, { sha256: SHA_A, bytes: 48213 }), null, "same bytes as the game");
  assert.equal(buildIconChange(sickle, catalogue.targets, { sha256: "nope", bytes: 1 }), null);
  assert.equal(buildIconChange(catalogue.entries[1], catalogue.targets, { sha256: SHA_B, bytes: 1 }), null, "no icon file to replace");
  assert.equal(buildIconChange(sickle, [], { sha256: SHA_B, bytes: 1 }), null, "no declared target");
  const newFile = { ...sickle, files: { icon: { ...sickle.files.icon, sha256: "" } } };
  assert.equal(buildIconChange(newFile, catalogue.targets, { sha256: SHA_B, bytes: 1 })?.baseSha256, null);
});

test("a text change holds only the fields that differ, with the game's values as base", () => {
  assert.deepEqual(buildTextChange(sickle, catalogue.targets, { name: "Makeshift Sickle", description: "A crude blade for cutting herbs." }), {
    kind: "json-fields",
    target: "item-text",
    path: "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json",
    set: { name: "Makeshift Sickle" },
    base: { name: "Makeshift sickle" }
  });
  assert.equal(buildTextChange(sickle, catalogue.targets, { name: "Makeshift sickle" }), null);
  assert.equal(buildTextChange(sickle, catalogue.targets, { name: "  Makeshift sickle \r\n" }), null, "whitespace is not a change");
  assert.equal(buildTextChange(sickle, catalogue.targets, { description: "x".repeat(4001) }), null);
  const nameOnly = [{ ...catalogue.targets[1], fields: ["name"] }];
  assert.equal(buildTextChange(sickle, nameOnly, { description: "New words." }), null, "field not on the allowlist");
  const noDescription = { ...sickle, fields: { name: "Makeshift sickle" } };
  assert.deepEqual(buildTextChange(noDescription, catalogue.targets, { description: "New words." })?.base, { description: null });
});

test("requests are built from a linked entry, one for the icon and one for the text", () => {
  const entry = loreEntry({ summary: "A sharp little blade." });
  const plan = planEntryProposals({
    entry,
    catalogueEntry: sickle,
    targets: catalogue.targets,
    parts: { icon: true, name: true, description: true },
    icon: { sha256: SHA_B, bytes: 5120 }
  });
  assert.deepEqual(plan.skipped, []);
  assert.equal(plan.proposals.length, 2);
  const [icon, text] = plan.proposals;
  assert.equal(icon.title, "Makeshift Sickle icon");
  assert.deepEqual(icon.origin, { kind: "entry", id: "entry-sickle", label: "Makeshift Sickle", field: "iconImage" });
  assert.deepEqual(icon.subject, { kind: "item", id: "makeshift_sickle" });
  assert.equal(icon.changes[0].kind, "file");
  assert.equal(text.title, "Makeshift Sickle name and description");
  assert.equal(text.origin.field, "title,summary");
  assert.deepEqual(text.changes[0], {
    kind: "json-fields",
    target: "item-text",
    path: "Assets/Gameplay/TalesOfTheTavern/makeshift_sickle.item.json",
    set: { name: "Makeshift Sickle", description: "A sharp little blade." },
    base: { name: "Makeshift sickle", description: "A crude blade for cutting herbs." }
  });
  assert.ok(icon.title.length <= 160 && text.summary.length <= 2000);

  const renameOnly = planEntryProposals({ entry: loreEntry(), catalogueEntry: sickle, targets: catalogue.targets, parts: { name: true } });
  assert.equal(renameOnly.proposals[0].summary, "Rename “Makeshift sickle” to “Makeshift Sickle”.");
});

test("nothing is sent when the content equals the game or is already on its way", () => {
  const same = planEntryProposals({
    entry: loreEntry({ title: "Makeshift sickle" }),
    catalogueEntry: sickle,
    targets: catalogue.targets,
    parts: { icon: true, name: true, description: true },
    icon: { sha256: SHA_A, bytes: 48213 }
  });
  assert.equal(same.proposals.length, 0);
  assert.deepEqual(same.skipped.map((item) => [item.part, item.reason]), [["icon", "same"], ["name", "same"], ["description", "same"]]);

  const waiting = [request()];
  const again = planEntryProposals({
    entry: loreEntry(),
    catalogueEntry: sickle,
    targets: catalogue.targets,
    parts: { icon: true },
    icon: { sha256: SHA_B, bytes: 100 },
    waiting
  });
  assert.equal(again.proposals.length, 0);
  assert.deepEqual(again.skipped.map((item) => item.reason), ["waiting"]);
  assert.equal(changeAlreadyWaiting([request({ state: "declined" })], waiting[0].changes[0]), false, "a declined request can be sent again");

  const unticked = planEntryProposals({ entry: loreEntry(), catalogueEntry: sickle, targets: catalogue.targets, parts: {} });
  assert.deepEqual(unticked, { proposals: [], skipped: [] });

  const blocked = planEntryProposals({ entry: loreEntry(), catalogueEntry: catalogue.entries[1], targets: catalogue.targets, parts: { icon: true }, icon: { sha256: SHA_B, bytes: 1 } });
  assert.deepEqual(blocked.skipped.map((item) => item.reason), ["blocked"]);
});

test("states read as plain sentences and sort into the page's three sections", () => {
  const date = (iso: string) => iso.slice(0, 10);
  assert.equal(describeChangeState(request()), "Waiting for approval");
  assert.equal(describeChangeState(request({ state: "accepted" })), "Accepted — Workshop will apply it when the project is next open");
  assert.equal(
    describeChangeState(request({ state: "applied", applied: { at: "2026-12-02T08:00:00.000Z", by: { email: "o@e.c", name: "Owner" }, result: "applied" } }), date),
    "In the game since 2026-12-02"
  );
  const declined = { decision: "decline", by: { email: "o@e.c", name: "Owner" }, at: "2026-12-02T08:00:00.000Z", note: "Too dark on the grass tile", via: "workshop" };
  assert.equal(describeChangeState(request({ state: "declined", decision: declined })), "Declined by Owner: Too dark on the grass tile");
  assert.equal(describeChangeState(request({ state: "declined", decision: { ...declined, note: "" } })), "Declined by Owner");
  assert.equal(describeChangeState(request({ state: "superseded" })), "Replaced by a newer change");
  assert.equal(describeChangeState(request({ state: "conflicted" })), "The game file changed since this was sent");
  assert.equal(
    describeChangeState(request({ state: "withdrawn", history: [{ at: "", by: { email: "art@example.com", name: "Art Director" }, event: "withdrawn", note: "" }] })),
    "Withdrawn by Art Director"
  );
  assert.equal(describeHistoryEvent({ at: "", by: { email: "o@e.c", name: "Owner" }, event: "accepted", note: "" }), "Owner accepted it");
  assert.equal(describeHistoryEvent({ at: "", by: { email: "o@e.c", name: "" }, event: "applied", note: "" }), "o@e.c applied it in the game");
  const replaced = { at: "", by: { email: "art@example.com", name: "Art Director" }, event: "superseded", note: "Replaced by cr_abc123" };
  assert.equal(describeHistoryEvent(replaced), "Art Director sent a newer change that replaces this one");
  assert.equal(historyEventNote(replaced), "", "request references never reach the page");
  assert.equal(historyEventNote({ ...replaced, event: "declined", note: " Too dark " }), "Too dark");

  assert.deepEqual(
    (["pending", "conflicted", "accepted", "applied", "declined", "superseded", "withdrawn"] as const).map(changeSection),
    ["waiting", "waiting", "accepted", "history", "history", "history", "history"]
  );
  const all = [request(), request({ id: "cr_2", state: "conflicted" }), request({ id: "cr_3", state: "accepted" }), request({ id: "cr_4", state: "applied" })];
  const groups = groupChangeRequests(all);
  assert.deepEqual([groups.waiting.length, groups.accepted.length, groups.history.length], [2, 1, 1]);
  assert.equal(countWaitingChanges(all), 2);
});

test("only admins decide; only the author withdraws", () => {
  const admin = { email: "owner@example.com", isAdmin: true };
  const author = { email: "ART@example.com ", isAdmin: false };
  const other = { email: "writer@example.com", isAdmin: false };
  assert.deepEqual(changeActionsFor(request(), admin), { accept: true, decline: true, applyAnyway: false, withdraw: false });
  assert.deepEqual(changeActionsFor(request(), author), { accept: false, decline: false, applyAnyway: false, withdraw: true });
  assert.deepEqual(changeActionsFor(request(), other), { accept: false, decline: false, applyAnyway: false, withdraw: false });
  assert.deepEqual(changeActionsFor(request({ state: "conflicted" }), admin), { accept: false, decline: true, applyAnyway: true, withdraw: false });
  assert.deepEqual(changeActionsFor(request({ state: "accepted" }), admin), { accept: false, decline: true, applyAnyway: false, withdraw: false });
  assert.deepEqual(changeActionsFor(request({ state: "accepted" }), author), { accept: false, decline: false, applyAnyway: false, withdraw: false });
  for (const state of ["applied", "declined", "superseded", "withdrawn"] as const) {
    assert.deepEqual(changeActionsFor(request({ state }), { email: "art@example.com", isAdmin: true }), { accept: false, decline: false, applyAnyway: false, withdraw: false }, state);
  }
});

test("local edits to linked entries are noticed; new, unlinked and untouched entries are not", () => {
  const before = [loreEntry(), normalizeEntry({ id: "unlinked", title: "Turnip" })];
  const renamed = loreEntry({ title: "Rusty Sickle" });
  const newIcon = loreEntry({ media: { iconImage: "https://drive.google.com/thumbnail?id=FILE2&sz=w1000", galleryImages: [], videoLinks: [], uploadedVideos: [] } });
  assert.deepEqual(diffLinkedEntries(before, before), []);
  assert.deepEqual(diffLinkedEntries(before, [renamed, before[1]]).map((edit) => edit.changed), [{ icon: false, name: true, description: false }]);
  assert.deepEqual(diffLinkedEntries(before, [newIcon, before[1]]).map((edit) => edit.changed), [{ icon: true, name: false, description: false }]);
  assert.deepEqual(diffLinkedEntries(before, [loreEntry({ internalLore: "private note" }), before[1]]), []);
  assert.deepEqual(diffLinkedEntries(before, [before[0], { ...before[1], title: "Big Turnip" }]), []);
  assert.deepEqual(diffLinkedEntries([before[1]], [renamed, before[1]]), [], "a brand new entry is not an edit");
  const justLinked = [normalizeEntry({ ...loreEntry(), gameLink: undefined }), before[1]];
  assert.deepEqual(diffLinkedEntries(justLinked, before), [], "linking alone is not an edit");

  const seen: string[] = [];
  announceLocalEntryChanges({ entries: before }, { entries: [renamed, before[1]] });
  const unsubscribe = subscribeLinkedEntryEdits((edits) => seen.push(...edits.map((edit) => edit.entry.title)));
  announceLocalEntryChanges({ entries: before }, { entries: before });
  announceLocalEntryChanges({ entries: before }, { entries: [renamed, before[1]] });
  unsubscribe();
  announceLocalEntryChanges({ entries: before }, { entries: [renamed, before[1]] });
  assert.deepEqual(seen, ["Rusty Sickle"]);
});

test("'Not now' is remembered for that value only", () => {
  let memory = rememberValue({}, "entry-sickle", "name", "Makeshift Sickle");
  assert.equal(isValueRemembered(memory, "entry-sickle", "name", "Makeshift Sickle"), true);
  assert.equal(isValueRemembered(memory, "entry-sickle", "name", "Rusty Sickle"), false);
  assert.equal(isValueRemembered(memory, "entry-sickle", "icon", "Makeshift Sickle"), false);
  assert.equal(isValueRemembered(memory, "other-entry", "name", "Makeshift Sickle"), false);
  assert.equal(isValueRemembered(memory, "entry-sickle", "name", ""), false);
  for (let index = 0; index < 500; index += 1) memory = rememberValue(memory, `entry-${index}`, "icon", `url-${index}`);
  assert.equal(Object.keys(memory).length, 400);
  assert.equal(isValueRemembered(memory, "entry-499", "icon", "url-499"), true);
});

interface Call { url: string; init: RequestInit }

function fakeFetch(answers: Array<{ status?: number; body?: unknown }>) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const answer = answers.shift() || { status: 500, body: {} };
    return new Response(answer.body === undefined ? "<html>not json</html>" : JSON.stringify(answer.body), { status: answer.status || 200 });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

test("the client never touches the network when game changes are switched off", async () => {
  const { calls, fetchImpl } = fakeFetch([]);
  const client = createGameChangesClient({ disabled: () => true, fetchImpl, getCredential: () => "token" });
  await assert.rejects(client.info(), (error) => classifyGameChangesError(error) === "off");
  await assert.rejects(client.list());
  await assert.rejects(client.catalogue());
  await assert.rejects(client.blobHas([SHA_A]));
  await assert.rejects(client.blobPut({ sha256: SHA_A, mediaType: "image/png", base64: "AA==" }));
  await assert.rejects(client.propose({ title: "t", summary: "", origin: { kind: "entry", id: "e", label: "l", field: "f" }, subject: { kind: "item", id: "i" }, changes: [] }));
  await assert.rejects(client.decide({ id: "cr_1", decision: "accept", ifRevision: 1 }));
  await assert.rejects(client.withdraw("cr_1", 1));
  await assert.rejects(client.get("cr_1"));
  assert.equal(client.blobUrl(SHA_A), "");
  assert.equal(calls.length, 0);
});

test("the client speaks the contract: same-origin, bearer credential, project id and revisions", async () => {
  const { calls, fetchImpl } = fakeFetch([
    { body: { ok: true, format: "stl.change-source/1", source: { id: "tavern-cook-book", name: "The Tavern Cook Book" }, user: { email: "Owner@Example.com", name: "Owner", role: "admin", accountId: "" }, projects: [GAME_PROJECT_ID] } },
    { body: { ok: true, requests: [request(), { broken: true }] } },
    { body: { ok: true, catalogue: null } },
    { body: { ok: true, missing: [SHA_B] } },
    { body: { ok: true, sha256: SHA_B, bytes: 3, existed: false } },
    { body: { ok: true, request: request({ id: "cr_new" }), superseded: ["cr_old"] } },
    { body: { ok: true, request: request({ state: "accepted", revision: 2 }) } },
    { body: { ok: true, request: request({ state: "withdrawn", revision: 2 }) } }
  ]);
  const client = createGameChangesClient({ fetchImpl, getCredential: () => "google-credential" });

  const info = await client.info();
  assert.equal(info.user.email, "owner@example.com");
  assert.equal(info.user.role, "admin");
  assert.equal((await client.list({ state: ["pending", "conflicted"] })).length, 1);
  assert.equal(await client.catalogue(), null);
  assert.deepEqual(await client.blobHas([SHA_B]), [SHA_B]);
  assert.deepEqual(await client.blobPut({ sha256: SHA_B, mediaType: "image/png", base64: "AAEC" }), { sha256: SHA_B, bytes: 3, existed: false });
  const proposal = planEntryProposals({ entry: loreEntry(), catalogueEntry: sickle, targets: catalogue.targets, parts: { icon: true }, icon: { sha256: SHA_B, bytes: 3 } }).proposals[0];
  assert.deepEqual((await client.propose(proposal)).superseded, ["cr_old"]);
  assert.equal((await client.decide({ id: "cr_1", decision: "accept", ifRevision: 1, force: true, note: "  " })).state, "accepted");
  assert.equal((await client.withdraw("cr_1", 1)).state, "withdrawn");

  assert.equal(calls[0].url, "/api/changes?action=info");
  assert.equal(calls[1].url, `/api/changes?action=list&project=${GAME_PROJECT_ID}&state=pending%2Cconflicted&limit=200`);
  assert.equal(calls[2].url, `/api/changes?action=catalogue&project=${GAME_PROJECT_ID}`);
  for (const call of calls) {
    assert.equal(call.init.credentials, "same-origin");
    assert.equal((call.init.headers as Record<string, string>).Authorization, "Bearer google-credential");
  }
  const body = (index: number) => JSON.parse(String(calls[index].init.body));
  assert.deepEqual(body(3), { action: "blob.has", project: GAME_PROJECT_ID, sha256: [SHA_B] });
  assert.deepEqual(body(4), { action: "blob.put", project: GAME_PROJECT_ID, sha256: SHA_B, mediaType: "image/png", base64: "AAEC" });
  assert.deepEqual(body(5), { action: "propose", project: GAME_PROJECT_ID, request: proposal });
  assert.deepEqual(body(6), { action: "decide", project: GAME_PROJECT_ID, id: "cr_1", decision: "accept", force: true, via: "source", ifRevision: 1 });
  assert.deepEqual(body(7), { action: "withdraw", project: GAME_PROJECT_ID, id: "cr_1", ifRevision: 1 });
  assert.equal(client.blobUrl(SHA_A.toUpperCase()), `/api/changes?action=blob&project=${GAME_PROJECT_ID}&sha256=${SHA_A}`);
  assert.equal(client.blobUrl("../../etc/passwd"), "");
});

test("a stale decision hands back the current request; set-up and sign-in problems are told apart", async () => {
  const current = request({ state: "declined", revision: 4 });
  const { fetchImpl } = fakeFetch([
    { status: 409, body: { ok: false, error: "This change was already declined.", request: current } },
    { status: 503, body: { ok: false, error: "Change requests are not set up yet." } },
    { status: 404 },
    { status: 404, body: { ok: false, error: "No such change request." } },
    { status: 401, body: { ok: false, error: "Sign in first." } },
    { status: 403, body: { ok: false, error: "Only admins decide." } },
    { status: 200, body: { ok: false, error: "Title is too long." } }
  ]);
  const client = createGameChangesClient({ fetchImpl });
  const conflict = await client.decide({ id: current.id, decision: "accept", ifRevision: 1 }).catch((error) => error);
  assert.ok(conflict instanceof GameChangesError);
  assert.equal(classifyGameChangesError(conflict), "conflict");
  assert.equal(conflict.request?.state, "declined");
  assert.equal(conflict.request?.revision, 4);
  assert.equal(conflict.message, "This change was already declined.");
  assert.equal(classifyGameChangesError(await client.list().catch((error) => error)), "notSetUp");
  assert.equal(classifyGameChangesError(await client.list().catch((error) => error)), "notSetUp", "the route missing entirely");
  assert.equal(classifyGameChangesError(await client.get("cr_x").catch((error) => error)), "error", "a real not-found is not 'not set up'");
  assert.equal(classifyGameChangesError(await client.list().catch((error) => error)), "signedOut");
  assert.equal(classifyGameChangesError(await client.list().catch((error) => error)), "forbidden");
  const refused = await client.list().catch((error) => error);
  assert.equal(refused.message, "Title is too long.");

  const fallbackPage = createGameChangesClient({ fetchImpl: fakeFetch([{ status: 200 }]).fetchImpl });
  assert.equal(classifyGameChangesError(await fallbackPage.list().catch((error) => error)), "notSetUp", "an HTML page is not an answer");

  const offline = createGameChangesClient({ fetchImpl: (async () => { throw new TypeError("failed to fetch"); }) as unknown as typeof fetch });
  const down = await offline.list().catch((error) => error);
  assert.equal(down.status, 0);
  assert.equal(classifyGameChangesError(down), "error");
});
