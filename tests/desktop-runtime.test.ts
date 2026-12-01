// How the web app decides where it is running: a browser tab, STL Workshop, or the desktop app.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  desktopHost,
  desktopSignInAvailable,
  isDesktopHostShell,
  readDesktopAccountLink,
  readDesktopHost,
  readWorkshopHost,
  resolveShellMode,
  resolveWorkshopMode,
  shellMode,
  workshopMode,
  workshopSignInAvailable
} from "../src/utils/workshopRuntime.ts";
import {
  completeDesktopAccountLink,
  hostBrowserSignInAvailable,
  loadDesktopAccountLink,
  signOutOfDesktopHost,
  usesExternalBrowserSignIn
} from "../src/utils/desktopShell.ts";

const bridge = (extra: Record<string, unknown> = {}) => ({
  version: 1,
  appId: "tavern-cook-book",
  shell: "electron",
  appVersion: "1.1.0",
  requestSession: async () => null,
  onSession: () => () => {},
  signIn: async () => ({ ok: true }),
  onCredential: () => () => {},
  signOut: async () => ({ ok: true }),
  accountLink: async () => ({ pending: false, name: "", linked: false }),
  ...extra
});
const workshop = (mode: string) => readWorkshopHost({ version: 1, mode, appId: "tavern-cook-book", requestSession: async () => null, onSession: () => () => {} });

test("without any bridge the app is a plain browser page, exactly as before", () => {
  assert.equal(workshopMode, "standalone");
  assert.equal(shellMode, "browser");
  assert.equal(desktopHost, null);
  assert.equal(isDesktopHostShell(), false);
  assert.equal(desktopSignInAvailable(), false);
  assert.equal(workshopSignInAvailable(), false);
  assert.equal(hostBrowserSignInAvailable(), false);
  assert.equal(usesExternalBrowserSignIn(), false, "Vercel keeps the in-page Google button");
  assert.equal(resolveShellMode("standalone", null), "browser");
});

test("the desktop bridge must have the exact expected shape", () => {
  assert.ok(readDesktopHost(bridge()));
  assert.ok(readDesktopHost(Object.freeze(bridge())), "the real bridge is frozen");
  for (const bad of [
    null, undefined, "bridge", {}, bridge({ version: 2 }), bridge({ shell: "tauri" }), bridge({ appId: "tales-codex" }),
    bridge({ appId: "stl-architect" }), bridge({ appVersion: 110 }), bridge({ requestSession: "x" }), bridge({ onSession: null }),
    bridge({ signIn: undefined }), bridge({ onCredential: 1 }), bridge({ signOut: {} }), bridge({ accountLink: undefined })
  ]) {
    assert.equal(readDesktopHost(bad), null, JSON.stringify(bad));
  }
  // The Workshop bridge and the desktop bridge are not interchangeable.
  assert.equal(readDesktopHost({ version: 1, mode: "live", appId: "tavern-cook-book", requestSession: async () => null, onSession: () => () => {} }), null);
  assert.equal(readWorkshopHost(bridge()), null);
});

test("the desktop bridge makes the app a desktop shell with no Workshop mode", () => {
  const host = readDesktopHost(bridge());
  assert.equal(resolveShellMode("standalone", host), "desktop");
  // The desktop bridge is no Workshop signal: the Workshop mode (and so the badge) stays off.
  assert.equal(resolveWorkshopMode(undefined, readWorkshopHost(bridge())), "standalone");
});

test("a Workshop mode always wins over the desktop bridge", () => {
  const host = readDesktopHost(bridge());
  for (const mode of ["offline", "live"] as const) {
    assert.equal(resolveShellMode(mode, host), "workshop", mode);
    assert.equal(resolveShellMode(mode, null), "workshop", mode);
  }
  // Offline still wins over everything, so the bridge can never lift the offline preview's limits.
  assert.equal(resolveShellMode(resolveWorkshopMode("offline", null), host), "workshop");
  assert.equal(resolveShellMode(resolveWorkshopMode("live", workshop("offline")), host), "workshop");
  assert.equal(resolveShellMode(resolveWorkshopMode("ofline", null), host), "workshop", "an unknown flag is offline, not desktop");
});

test("outside the desktop app the account link helpers do nothing and never throw", async () => {
  assert.deepEqual(await loadDesktopAccountLink(), { pending: false, name: "", linked: false });
  assert.deepEqual(await completeDesktopAccountLink(), { pending: false, name: "", linked: false });
  await signOutOfDesktopHost();
  assert.deepEqual(readDesktopAccountLink({ pending: true, name: "  Edie From The Launcher  ", linked: false, linkToken: "must-not-be-kept" }), {
    pending: true, name: "Edie From The Launcher", linked: false
  });
  assert.deepEqual(readDesktopAccountLink({ pending: false, name: "Edie", linked: true }), { pending: false, name: "Edie", linked: true });
  assert.deepEqual(readDesktopAccountLink([{ pending: true }]), { pending: false, name: "", linked: false });
});
