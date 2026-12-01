import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ACCESS_UNCHECKED_ERROR,
  authorizeTeamIdentity,
  createTeamAccess,
  DEFAULT_ACCESS_USERS,
  MAIN_ADMIN_EMAIL,
  NOT_A_MEMBER_ERROR,
  resolveRoleFromSettings,
  roleCanEdit,
  roleIsAdmin,
  roleMeets,
  teamAccessUsersFromSettings
} from "../server/teamAccess.js";
import { EDITOR, FREELANCER, SECOND_ADMIN, STRANGER, teamSettingsPayload, VIEWER } from "./support/team.ts";

test("roles come from the team settings document", () => {
  const settings = teamSettingsPayload();
  assert.equal(resolveRoleFromSettings(SECOND_ADMIN, settings), "admin");
  assert.equal(resolveRoleFromSettings(EDITOR, settings), "editor");
  assert.equal(resolveRoleFromSettings(FREELANCER, settings), "freelancer");
  assert.equal(resolveRoleFromSettings(VIEWER, settings), "viewer");
  assert.equal(resolveRoleFromSettings(STRANGER, settings), null);
  assert.equal(resolveRoleFromSettings("", settings), null);
});

test("emails are compared trimmed and lower-cased", () => {
  const settings = { accessUsers: [{ email: "  Mixed.Case@Team.Test ", role: "editor" }] };
  assert.equal(resolveRoleFromSettings("mixed.case@team.test", settings), "editor");
  assert.equal(resolveRoleFromSettings(" MIXED.CASE@TEAM.TEST", settings), "editor");
});

test("the main admin is always an admin, whatever the settings say", () => {
  assert.equal(resolveRoleFromSettings(MAIN_ADMIN_EMAIL, null), "admin");
  assert.equal(resolveRoleFromSettings(MAIN_ADMIN_EMAIL, { accessUsers: [{ email: MAIN_ADMIN_EMAIL, role: "viewer" }] }), "admin");
  assert.equal(resolveRoleFromSettings(MAIN_ADMIN_EMAIL, { accessUsers: [] }), "admin");
});

test("the built-in users apply when the settings document lacks them", () => {
  const backup = DEFAULT_ACCESS_USERS[1];
  for (const settings of [null, undefined, {}, { accessUsers: [] }, { accessUsers: "nope" }, teamSettingsPayload()]) {
    assert.equal(resolveRoleFromSettings(backup.email, settings), backup.role);
  }
  // The settings document can still change a built-in user's role (except the main admin's).
  assert.equal(resolveRoleFromSettings(backup.email, { accessUsers: [{ email: backup.email, role: "viewer" }] }), "viewer");
});

test("unreadable entries are ignored and unknown roles fall back to viewer", () => {
  const settings = {
    accessUsers: [null, 7, "x", { email: "no-at-sign", role: "admin" }, { role: "admin" }, { email: "odd@team.test", role: "owner" }]
  };
  assert.equal(resolveRoleFromSettings("no-at-sign", settings), null);
  assert.equal(resolveRoleFromSettings("odd@team.test", settings), "viewer");
  assert.equal(teamAccessUsersFromSettings(settings).length, DEFAULT_ACCESS_USERS.length + 1);
});

test("the built-in list matches the one the browser uses", () => {
  const source = readFileSync(new URL("../src/utils/accessControl.ts", import.meta.url), "utf8");
  assert.match(source, new RegExp(`const MAIN_ADMIN_EMAIL = "${MAIN_ADMIN_EMAIL.replace(/\./g, "\\.")}"`));
  const block = source.slice(source.indexOf("export const DEFAULT_ACCESS_USERS"), source.indexOf("];", source.indexOf("export const DEFAULT_ACCESS_USERS")));
  const browserUsers = [...block.matchAll(/email: "([^"]+)", role: "([^"]+)"/g)].map((match) => `${match[1]}:${match[2]}`);
  assert.deepEqual(browserUsers, DEFAULT_ACCESS_USERS.map((user) => `${user.email}:${user.role}`));
});

test("who may edit and who is an admin", () => {
  assert.deepEqual(["viewer", "freelancer", "editor", "admin"].map((role) => roleCanEdit(role as never)), [false, true, true, true]);
  assert.deepEqual(["viewer", "freelancer", "editor", "admin"].map((role) => roleIsAdmin(role as never)), [false, false, false, true]);
  assert.equal(roleCanEdit(null), false);
  assert.equal(roleMeets(null, "member"), false);
  assert.equal(roleMeets("viewer", "member"), true);
  assert.equal(roleMeets("viewer", "edit"), false);
  assert.equal(roleMeets("editor", "admin"), false);
});

test("the settings read is cached for about 30 seconds and can be invalidated", async () => {
  let reads = 0;
  let clock = 1_000_000;
  let payload: unknown = teamSettingsPayload();
  const access = createTeamAccess({ readSettings: async () => { reads += 1; return payload; }, now: () => clock });

  assert.equal((await access.resolve(EDITOR)).role, "editor");
  assert.equal((await access.resolve(VIEWER)).role, "viewer");
  assert.equal(reads, 1);

  payload = { accessUsers: [{ email: EDITOR, role: "viewer" }] };
  clock += 29_000;
  assert.equal((await access.resolve(EDITOR)).role, "editor", "still the cached list");
  assert.equal(reads, 1);

  clock += 2_000;
  assert.equal((await access.resolve(EDITOR)).role, "viewer", "re-read after 30 seconds");
  assert.equal(reads, 2);

  payload = teamSettingsPayload();
  access.invalidate();
  assert.equal((await access.resolve(EDITOR)).role, "editor", "re-read straight after a save");
  assert.equal(reads, 3);
});

test("concurrent lookups share one settings read", async () => {
  let reads = 0;
  const access = createTeamAccess({
    readSettings: async () => { reads += 1; await new Promise((resolve) => setTimeout(resolve, 5)); return teamSettingsPayload(); }
  });
  const roles = await Promise.all([EDITOR, VIEWER, STRANGER].map((email) => access.resolve(email)));
  assert.deepEqual(roles.map((entry) => entry.role), ["editor", "viewer", null]);
  assert.equal(reads, 1);
});

test("when the settings cannot be read, only the built-in users are known and the answer says so", async () => {
  const access = createTeamAccess({ readSettings: async () => { throw new Error("storage is down"); } });
  assert.deepEqual(await access.resolve(EDITOR), { role: null, label: "", checked: false });
  assert.equal((await access.resolve(DEFAULT_ACCESS_USERS[1].email)).role, "freelancer");
  // The main admin never depends on the settings being readable.
  const admin = await access.resolve(MAIN_ADMIN_EMAIL);
  assert.equal(admin.role, "admin");
  assert.equal(admin.checked, true);
});

test("a short outage keeps the last team list that was read", async () => {
  let failing = false;
  let clock = 0;
  const access = createTeamAccess({
    readSettings: async () => { if (failing) throw new Error("down"); return teamSettingsPayload(); },
    now: () => clock
  });
  assert.equal((await access.resolve(EDITOR)).role, "editor");
  failing = true;
  clock += 60_000;
  assert.deepEqual(await access.resolve(EDITOR), { role: "editor", label: "Edie Editor", checked: true });
  clock += 11 * 60_000;
  assert.equal((await access.resolve(EDITOR)).checked, false, "too old to trust");
});

test("authorizing an identity: member, edit and admin requirements", async () => {
  const access = createTeamAccess({ readSettings: async () => teamSettingsPayload() });
  const check = (email: string, need: "member" | "edit" | "admin") => authorizeTeamIdentity({ email }, need, access);

  assert.deepEqual(await check(STRANGER, "member"), { ok: false, status: 403, error: NOT_A_MEMBER_ERROR });
  const viewer = await check(VIEWER, "member");
  assert.equal(viewer.ok && viewer.role, "viewer");
  assert.equal(viewer.ok && viewer.name, "Vic Viewer");

  const viewerEdit = await check(VIEWER, "edit");
  assert.equal(viewerEdit.ok, false);
  assert.equal(!viewerEdit.ok && viewerEdit.status, 403);
  assert.equal((await check(FREELANCER, "edit")).ok, true);
  assert.equal((await check(EDITOR, "edit")).ok, true);

  const editorAdmin = await check(EDITOR, "admin");
  assert.equal(!editorAdmin.ok && editorAdmin.status, 403);
  assert.equal((await check(SECOND_ADMIN, "admin")).ok, true);
  assert.equal((await check(MAIN_ADMIN_EMAIL, "admin")).ok, true);

  // A member without a saved label is named by their email.
  const unnamed = await authorizeTeamIdentity({ email: "editor2@team.test", accountId: "acct-1" }, "member", access);
  assert.deepEqual(unnamed, { ok: true, email: "editor2@team.test", role: "editor", name: "editor2@team.test", accountId: "acct-1" });
});

test("an unreadable team list is a 503, not a refusal", async () => {
  const access = createTeamAccess({ readSettings: async () => { throw new Error("down"); } });
  assert.deepEqual(await authorizeTeamIdentity({ email: EDITOR }, "member", access), {
    ok: false,
    status: 503,
    error: ACCESS_UNCHECKED_ERROR
  });
});

test("an email missing from the cached list is looked up again before it is refused", async () => {
  let reads = 0;
  let clock = 1_000_000;
  let payload: unknown = { accessUsers: [{ email: EDITOR, role: "editor", label: "Edie Editor" }] };
  const access = createTeamAccess({ readSettings: async () => { reads += 1; return payload; }, now: () => clock });

  // This instance read the list a moment ago...
  assert.equal((await access.resolve(EDITOR)).role, "editor");
  assert.equal(reads, 1);
  // ...then an admin added a member through another instance. Their first call here is not refused.
  payload = { accessUsers: [{ email: EDITOR, role: "editor" }, { email: VIEWER, role: "viewer", label: "Vic Viewer" }] };
  clock += 1_000;
  assert.deepEqual(await access.resolve(VIEWER), { role: "viewer", label: "Vic Viewer", checked: true });
  assert.equal(reads, 2, "one more read, because the cached list did not have them");
  // The list read for them is the cached list now.
  assert.equal((await access.resolve(VIEWER)).role, "viewer");
  assert.equal((await access.resolve(EDITOR)).role, "editor");
  assert.equal(reads, 2);

  // Through authorizeTeamIdentity the same: allowed, not "not on the team".
  payload = { accessUsers: [{ email: EDITOR, role: "editor" }, { email: VIEWER, role: "viewer" }, { email: FREELANCER, role: "freelancer" }] };
  clock += 6_000;
  assert.equal((await authorizeTeamIdentity({ email: FREELANCER }, "edit", access)).ok, true);
  assert.equal(reads, 3);
});

test("a stranger causes at most one extra read every five seconds", async () => {
  let reads = 0;
  let clock = 1_000_000;
  const access = createTeamAccess({ readSettings: async () => { reads += 1; return teamSettingsPayload(); }, now: () => clock });

  // A list that was just read is the answer: no second read for the same question.
  assert.deepEqual(await access.resolve(STRANGER), { role: null, label: "", checked: true });
  assert.equal(reads, 1);

  // From the cache: one re-read, then none however often they ask.
  clock += 100;
  assert.equal((await access.resolve(STRANGER)).role, null);
  assert.equal(reads, 2);
  for (let attempt = 0; attempt < 50; attempt += 1) {
    clock += 90;
    assert.equal((await access.resolve(attempt % 2 ? STRANGER : `someone-${attempt}@elsewhere.test`)).role, null);
  }
  assert.equal(reads, 2, "4.5 seconds of asking, by any number of strangers, read nothing");
  assert.deepEqual(await authorizeTeamIdentity({ email: STRANGER }, "member", access), { ok: false, status: 403, error: NOT_A_MEMBER_ERROR });
  assert.equal(reads, 2);

  // Five seconds after the last such read, one more.
  clock += 500;
  assert.equal((await access.resolve(STRANGER)).role, null);
  assert.equal(reads, 3);
  await Promise.all(Array.from({ length: 20 }, () => access.resolve(STRANGER)));
  assert.equal(reads, 3);

  // Members never cause one, and the bound is adjustable.
  clock += 10_000;
  assert.equal((await access.resolve(EDITOR)).role, "editor");
  assert.equal(reads, 3);
  const eager = createTeamAccess({ readSettings: async () => { reads += 1; return teamSettingsPayload(); }, now: () => clock, missRefreshMs: 0 });
  reads = 0;
  await eager.resolve(STRANGER);
  await eager.resolve(STRANGER);
  await eager.resolve(STRANGER);
  assert.equal(reads, 3, "the first read, then one for each miss from the cache");
});

test("when the re-read fails, the cached list still answers", async () => {
  let failing = false;
  let clock = 0;
  const access = createTeamAccess({
    readSettings: async () => { if (failing) throw new Error("down"); return teamSettingsPayload(); },
    now: () => clock
  });
  assert.equal((await access.resolve(EDITOR)).role, "editor");
  failing = true;
  clock += 1_000;
  assert.deepEqual(await access.resolve(STRANGER), { role: null, label: "", checked: true }, "refused on the list that was read a second ago");
  assert.equal((await access.resolve(EDITOR)).role, "editor");
});
