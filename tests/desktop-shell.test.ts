// The desktop app's pure modules (desktop/*.cjs), run with plain Node: no Electron, no window,
// and no network beyond a loopback socket this file opens itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createRequire } from "node:module";
import { isAllowedDesktopReturnUrl } from "../src/utils/desktopShell.ts";
import { validateLauncherSessionPayload } from "../src/utils/launcherProtocol.ts";
import { readDesktopAccountLink } from "../src/utils/workshopRuntime.ts";

const require = createRequire(import.meta.url);
const { APP_ID, PRODUCTION_URL, resolveAppUrl, createPolicy, isLoopbackUrl } = require("../desktop/app-url.cjs");
const { SIGNON_VARIABLES, takeSignOnEnvironment, readSignOnAnswer, parseTime } = require("../desktop/signon-env.cjs");
const { GOOGLE_SIGN_IN, credentialClaims, startReceiver } = require("../desktop/signin-receiver.cjs");
const { fitBounds, DEFAULT_SIZE, MIN_SIZE } = require("../desktop/window-state.cjs");

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const TICKET = "launcher-ticket.0123456789abcdefABCDEF_-";

// ---- Which address the window shows ------------------------------------------------------------

test("the app shows production unless a loopback address is named", () => {
  assert.deepEqual(resolveAppUrl({}), { origin: PRODUCTION_URL, url: `${PRODUCTION_URL}/`, overridden: false, ignored: "" });
  assert.equal(PRODUCTION_URL, "https://the-tavern-cook-book.vercel.app");

  for (const [value, origin] of [
    ["http://127.0.0.1:5173", "http://127.0.0.1:5173"],
    ["http://localhost:5173/", "http://localhost:5173"],
    ["http://[::1]:5173", "http://[::1]:5173"],
    ["https://localhost:8443/some/page?x=1", "https://localhost:8443"],
    ["  http://127.0.0.1:5182  ", "http://127.0.0.1:5182"]
  ]) {
    assert.deepEqual(resolveAppUrl({ TAVERN_COOKBOOK_URL: value }), { origin, url: `${origin}/`, overridden: true, ignored: "" }, value);
  }

  // Anything that is not loopback is ignored: the environment can never point the app at another site.
  for (const value of [
    "https://evil.example", "https://the-tavern-cook-book.vercel.app.evil.example", "http://127.0.0.1.evil.example:5173",
    "http://localhost.evil.example", "http://user:pw@127.0.0.1:5173", "http://192.168.1.20:5173", "http://0.0.0.0:5173",
    "file:///C:/page.html", "javascript:alert(1)", "127.0.0.1:5173", "not a url"
  ]) {
    const resolved = resolveAppUrl({ TAVERN_COOKBOOK_URL: value });
    assert.equal(resolved.origin, PRODUCTION_URL, value);
    assert.equal(resolved.overridden, false, value);
    assert.equal(resolved.ignored, value, value);
    assert.equal(isLoopbackUrl(value), false, value);
  }
});

test("the window may only navigate inside the Cook Book's own origin", () => {
  const policy = createPolicy(PRODUCTION_URL);
  for (const ok of [`${PRODUCTION_URL}/`, `${PRODUCTION_URL}/?readonly=1#characters`, `${PRODUCTION_URL}/api/session`]) {
    assert.equal(policy.isAppUrl(ok), true, ok);
  }
  for (const bad of [
    "https://the-tavern-cook-book.vercel.app.evil.example/", "https://evil.example/?next=https://the-tavern-cook-book.vercel.app",
    "http://the-tavern-cook-book.vercel.app/", "https://the-tavern-cook-book.vercel.app:8443/", "https://user:pw@the-tavern-cook-book.vercel.app/",
    "https://accounts.google.com/", "file:///C:/Windows/system32", "javascript:alert(1)", "data:text/html,<h1>x</h1>", "about:blank", "", null
  ]) {
    assert.equal(policy.isAppUrl(bad), false, String(bad));
  }
  assert.equal(policy.isAppOrigin(PRODUCTION_URL), true);
  assert.equal(policy.isAppOrigin("https://accounts.google.com"), false);
  assert.equal(policy.loopback, false);

  const local = createPolicy("http://127.0.0.1:5173");
  assert.equal(local.loopback, true);
  assert.equal(local.isAppUrl("http://127.0.0.1:5173/#story"), true);
  assert.equal(local.isAppUrl("http://127.0.0.1:5174/"), false, "another port is another origin");
  assert.equal(local.isAppUrl(`${PRODUCTION_URL}/`), false);
});

test("only HTTPS addresses are handed to the system browser", () => {
  const policy = createPolicy(PRODUCTION_URL);
  assert.equal(policy.externalUrl("https://docs.google.com/document/d/abc"), "https://docs.google.com/document/d/abc");
  for (const bad of ["http://example.com/", "file:///C:/Windows/System32/calc.exe", "ms-settings:", "mailto:someone@example.com", "javascript:alert(1)", "https://user:pw@example.com/", "smb://server/share", "", "not a url"]) {
    assert.equal(policy.externalUrl(bad), "", bad);
  }
});

test("the sign-in address is the app's own page with a return address the page accepts", () => {
  const policy = createPolicy(PRODUCTION_URL);
  const returnUrl = "http://127.0.0.1:51432/stl-workshop/auth/abcdefghijklmnopqrstuv";
  const signIn = new URL(policy.signInUrl(returnUrl));
  assert.equal(signIn.origin, PRODUCTION_URL);
  assert.equal(signIn.pathname, "/");
  assert.equal(signIn.searchParams.get("desktopAuth"), "1");
  assert.equal(signIn.searchParams.get("desktopReturn"), returnUrl);
  assert.equal(policy.signInUrlAllowed(signIn.href), true);
  assert.equal(policy.signInUrlAllowed("https://evil.example/?desktopAuth=1"), false);
  assert.equal(policy.signInUrlAllowed(`${PRODUCTION_URL}/`), false);
  assert.equal(policy.sessionUrl("signon"), `${PRODUCTION_URL}/api/session?mode=signon`);
  assert.equal(policy.sessionUrl("link"), `${PRODUCTION_URL}/api/session?mode=link`);
  // During development the loopback app's own sign-in page may be opened; nothing else over HTTP.
  const local = createPolicy("http://127.0.0.1:5173");
  assert.equal(local.signInUrlAllowed(local.signInUrl(returnUrl)), true);
  assert.equal(local.externalUrl("http://127.0.0.1:5173/"), "");
});

// ---- The Launcher's ticket in the environment --------------------------------------------------

const launcherEnv = (overrides: Record<string, string | undefined> = {}) => ({
  PATH: "C:\\Windows",
  STL_APP_SIGNON_TICKET: TICKET,
  STL_APP_SIGNON_EXPIRES_AT: new Date(NOW + 120_000).toISOString(),
  STL_APP_SIGNON_ISSUER: "https://stlproductionz.io",
  STL_APP_ID: "tavern-cook-book",
  STL_APP_CHANNEL: "stable",
  STL_ACCOUNT_NAME: "Edie From The Launcher",
  ...overrides
});

test("the ticket is read once and every Launcher variable leaves the environment", () => {
  const env = launcherEnv();
  const taken = takeSignOnEnvironment(env, NOW);
  assert.deepEqual(taken, {
    ticket: TICKET, reason: "ready", accountName: "Edie From The Launcher", channel: "stable",
    issuer: "https://stlproductionz.io", expiresAt: NOW + 120_000
  });
  assert.deepEqual(env, { PATH: "C:\\Windows" }, "nothing a child process could inherit is left");
  assert.equal(SIGNON_VARIABLES.length, 6);
  // A second read finds nothing.
  assert.deepEqual(takeSignOnEnvironment(env, NOW), { ticket: "", reason: "none", accountName: "", channel: "", issuer: "", expiresAt: 0 });
  assert.equal(APP_ID, "tavern-cook-book");
});

test("a ticket that is expired, malformed or meant for another app is dropped, and still removed", () => {
  for (const [overrides, reason] of [
    [{ STL_APP_SIGNON_EXPIRES_AT: new Date(NOW - 1000).toISOString() }, "expired"],
    [{ STL_APP_SIGNON_EXPIRES_AT: String(Math.floor(NOW / 1000) - 5) }, "expired"],
    [{ STL_APP_ID: "stl-architect" }, "other-app"],
    [{ STL_APP_SIGNON_TICKET: "has spaces and \"quotes\" in it" }, "malformed"],
    [{ STL_APP_SIGNON_TICKET: "short" }, "malformed"],
    [{ STL_APP_SIGNON_TICKET: "" }, "none"],
    [{ STL_APP_SIGNON_TICKET: undefined }, "none"]
  ] as const) {
    const env = launcherEnv(overrides);
    const taken = takeSignOnEnvironment(env, NOW);
    assert.equal(taken.ticket, "", reason);
    assert.equal(taken.reason, reason);
    assert.deepEqual(Object.keys(env), ["PATH"], reason);
  }
  // No app id and no expiry are both fine: the backend checks the ticket itself.
  assert.equal(takeSignOnEnvironment(launcherEnv({ STL_APP_ID: undefined, STL_APP_SIGNON_EXPIRES_AT: undefined }), NOW).reason, "ready");
  assert.equal(takeSignOnEnvironment(launcherEnv({ STL_APP_SIGNON_EXPIRES_AT: "whenever" }), NOW).reason, "ready");
  // Times: ISO text, seconds or milliseconds.
  assert.equal(parseTime("2026-12-01T12:00:00.000Z"), NOW);
  assert.equal(parseTime(String(NOW / 1000)), NOW);
  assert.equal(parseTime(String(NOW)), NOW);
  assert.equal(parseTime(""), 0);
  // A display name cannot smuggle control characters into the page.
  assert.equal(takeSignOnEnvironment(launcherEnv({ STL_ACCOUNT_NAME: "Edie\u0000\n<b>" }), NOW).accountName, "Edie  <b>");
});

test("the backend's sign-on answer becomes a session, a waiting link, or nothing", () => {
  const signedIn = readSignOnAnswer(200, { ok: true, email: " Editor@Team.Test ", role: "editor", name: "Edie Editor", accountId: "x", linked: true });
  assert.deepEqual(signedIn, {
    outcome: "signed-in",
    session: { type: "stl-workshop-session", appId: "tavern-cook-book", user: { email: "editor@team.test", name: "Edie Editor", role: "editor" } }
  });
  // The web app accepts exactly this payload through the launcher session validation.
  const validated = validateLauncherSessionPayload(signedIn.session);
  assert.equal(validated.ok, true);
  assert.equal(validated.ok && validated.value.user?.email, "editor@team.test");
  assert.equal(validated.ok && validated.value.user?.role, "editor");
  assert.equal(validated.ok && validated.value.googleCredential, "");

  const waiting = readSignOnAnswer(200, { ok: false, needsLink: true, account: { name: "Edie From The Launcher" }, linkToken: "tcl1.payload.signature", linkTokenExpiresAt: new Date(NOW).toISOString() });
  assert.deepEqual(waiting, { outcome: "needs-link", link: { token: "tcl1.payload.signature", name: "Edie From The Launcher", expiresAt: NOW } });
  assert.equal(readSignOnAnswer(200, { ok: false, needsLink: true, account: {}, linkToken: "tcl1.p.s" }, "Fallback Name").link.name, "Fallback Name");
  // What the page is told about a waiting link never includes the token.
  assert.deepEqual(readDesktopAccountLink({ pending: true, name: waiting.link.name, linked: false }), { pending: true, name: "Edie From The Launcher", linked: false });
  assert.deepEqual(readDesktopAccountLink(null), { pending: false, name: "", linked: false });
  assert.deepEqual(readDesktopAccountLink({ pending: "yes", name: 4, linked: 1 }), { pending: false, name: "", linked: false });

  for (const [status, body] of [
    [503, { ok: false, error: "not set up" }], [401, { ok: false }], [429, {}], [200, null], [200, "ok"], [200, { ok: true }],
    [200, { ok: true, email: "editor@team.test", role: "owner" }], [200, { ok: true, email: "editor@team.test", role: null }],
    [200, { ok: false, needsLink: true }], [500, { ok: true, email: "editor@team.test", role: "editor" }]
  ] as const) {
    assert.deepEqual(readSignOnAnswer(status, body), { outcome: "failed" }, JSON.stringify(body));
  }
});

// ---- The one-time loopback sign-in receiver ----------------------------------------------------

const AUDIENCE = GOOGLE_SIGN_IN.audiences[0];
function googleCredential(overrides: Record<string, unknown> = {}) {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const body = { iss: "https://accounts.google.com", aud: AUDIENCE, email: "Editor@Team.Test", email_verified: true, name: "Edie Editor", exp: Math.floor(NOW / 1000) + 3600, ...overrides };
  return `${encode({ alg: "RS256", typ: "JWT" })}.${encode(body)}.c2lnbmF0dXJl`;
}

function get(url: string, host?: string): Promise<{ status: number; body: string; location: string }> {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const request = http.request({ host: target.hostname, port: target.port, path: target.pathname + target.search, method: "GET", headers: host ? { Host: host } : {} }, (response) => {
      let body = "";
      response.on("data", (chunk) => { body += chunk; });
      response.on("end", () => resolve({ status: response.statusCode || 0, body, location: String(response.headers.location || "") }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("the credential's issuer, audience, verified email and expiry are checked", () => {
  assert.deepEqual(credentialClaims(googleCredential(), GOOGLE_SIGN_IN, NOW), { email: "editor@team.test", name: "Edie Editor", exp: NOW + 3_600_000 });
  assert.ok(credentialClaims(googleCredential({ iss: "accounts.google.com", email_verified: "true", aud: [AUDIENCE] }), GOOGLE_SIGN_IN, NOW));
  for (const [overrides, message] of [
    [{ iss: "https://accounts.evil.example" }, /issuer/],
    [{ aud: "some-other-client.apps.googleusercontent.com" }, /different application/],
    [{ email_verified: false }, /verified email/],
    [{ email: "not-an-email" }, /verified email/],
    [{ exp: Math.floor(NOW / 1000) - 10 }, /expired/],
    [{ exp: Math.floor(NOW / 1000) + 30 }, /expired/],
    [{ exp: undefined }, /expired/]
  ] as const) {
    assert.throws(() => credentialClaims(googleCredential(overrides), GOOGLE_SIGN_IN, NOW), message, JSON.stringify(overrides));
  }
  for (const bad of ["", "abc", "a.b", "a.b.c.d", `${"x".repeat(9000)}.y.z`, "aaa.bm90LWpzb24.ccc", 42, null]) {
    assert.throws(() => credentialClaims(bad, GOOGLE_SIGN_IN, NOW), /credential/, String(bad).slice(0, 12));
  }
});

test("the receiver answers one request on its own path and hands the credential over once", async () => {
  const received: Array<{ token: string; email: string }> = [];
  const errors: string[] = [];
  const receiver = await startReceiver({ onCredential: (value: { token: string; email: string }) => received.push(value), onError: (error: Error) => errors.push(error.message), now: () => NOW });
  try {
    assert.match(receiver.returnUrl, /^http:\/\/127\.0\.0\.1:\d+\/stl-workshop\/auth\/[A-Za-z0-9_-]{32}$/);
    assert.equal(isAllowedDesktopReturnUrl(receiver.returnUrl), true, "the sign-in page accepts this return address");
    const port = new URL(receiver.returnUrl).port;
    const credential = googleCredential();

    // Wrong path, and the right path reached under another name: both are a plain 404 and use nothing up.
    assert.equal((await get(`http://127.0.0.1:${port}/stl-workshop/auth/guessguessguessguessguess?credential=${credential}`)).status, 404);
    assert.equal((await get(`${receiver.returnUrl}?credential=${credential}`, `evil.example:${port}`)).status, 404);
    assert.equal((await get(`${receiver.returnUrl}?credential=${credential}`, `localhost:${port}`)).status, 404);
    assert.equal(received.length, 0);

    // The address with the credential in it shows nothing: the browser is sent on to one without it.
    const back = await get(`${receiver.returnUrl}?credential=${credential}`);
    assert.equal(back.status, 303);
    assert.equal(back.location, `${new URL(receiver.returnUrl).pathname}/done`);
    assert.doesNotMatch(back.location, /credential|\?|eyJ/, "the address the browser keeps carries no credential");
    assert.equal(back.body, "");
    assert.deepEqual(received.map(({ token, email }) => ({ token, email })), [{ token: credential, email: "editor@team.test" }]);

    // One time only: the same address no longer answers, even while the closing page waits.
    const again = await get(`${receiver.returnUrl}?credential=${credential}`).catch(() => ({ status: 0, body: "", location: "" }));
    assert.equal(again.status, 404);
    assert.equal((await get(`http://127.0.0.1:${port}${back.location}`, `localhost:${port}`)).status, 404, "the closing page is not answered under another name either");

    const done = await get(`http://127.0.0.1:${port}${back.location}`);
    assert.equal(done.status, 200);
    assert.match(done.body, /Signed in to The Tavern Cook Book/);
    assert.doesNotMatch(done.body, new RegExp(credential.split(".")[1]), "the page does not echo the credential");

    // The closing page is shown once, and then the receiver is gone.
    const after = await get(`http://127.0.0.1:${port}${back.location}`).catch(() => ({ status: 0, body: "", location: "" }));
    assert.notEqual(after.status, 200);
    assert.notEqual((await get(`${receiver.returnUrl}?credential=${credential}`).catch(() => ({ status: 0, body: "", location: "" }))).status, 303);
    assert.equal(received.length, 1);
    assert.deepEqual(errors, []);
  } finally {
    receiver.close();
  }
});

test("a credential that fails the checks is not handed to the page", async () => {
  for (const [overrides, message] of [[{ aud: "another-client" }, /different application/], [{ email_verified: false }, /verified email/], [{ exp: 1 }, /expired/]] as const) {
    const received: unknown[] = [];
    const errors: string[] = [];
    const receiver = await startReceiver({ onCredential: (value: unknown) => received.push(value), onError: (error: Error) => errors.push(error.message), now: () => NOW });
    try {
      // A refused credential leaves the address bar and the history the same way.
      const back = await get(`${receiver.returnUrl}?credential=${googleCredential(overrides)}`);
      assert.equal(back.status, 303);
      assert.doesNotMatch(back.location, /credential|\?|eyJ/);
      const answer = await get(`${new URL(receiver.returnUrl).origin}${back.location}`);
      assert.equal(answer.status, 400);
      assert.match(answer.body, /Sign-in was not completed/);
      assert.deepEqual(received, []);
      assert.equal(errors.length, 1);
      assert.match(errors[0], message);
    } finally {
      receiver.close();
    }
  }
  // Nobody came back: the receiver gives up and says so once.
  const errors: string[] = [];
  const abandoned = await startReceiver({ onCredential: () => assert.fail("no credential was sent"), onError: (error: Error) => errors.push(error.message), timeoutMs: 30 });
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.deepEqual(errors, ["Sign-in timed out. Start the sign-in again."]);
  const late = await get(`${abandoned.returnUrl}?credential=${googleCredential()}`).catch(() => ({ status: 0, body: "", location: "" }));
  assert.equal(late.status === 200 || late.status === 303, false);

  // The browser never follows the redirect: the receiver still closes on its own.
  const unfollowed = await startReceiver({ onCredential: () => {}, onError: (error: Error) => errors.push(error.message), now: () => NOW, doneWaitMs: 30 });
  const sentOn = await get(`${unfollowed.returnUrl}?credential=${googleCredential()}`);
  assert.equal(sentOn.status, 303);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const gone = await get(`${new URL(unfollowed.returnUrl).origin}${sentOn.location}`).catch(() => ({ status: 0, body: "", location: "" }));
  assert.equal(gone.status, 0, "nothing is listening any more");
  assert.equal(errors.length, 1, "and that was not an error");
});

// ---- Window bounds -----------------------------------------------------------------------------

test("the window reopens where it was only while that is still on a screen", () => {
  const screens = [{ x: 0, y: 0, width: 1920, height: 1040 }, { x: 1920, y: 0, width: 2560, height: 1400 }];
  assert.deepEqual(fitBounds(null, screens), { ...DEFAULT_SIZE, maximized: false });
  assert.deepEqual(fitBounds({ x: 100, y: 80, width: 1500, height: 900, maximized: true }, screens), { x: 100, y: 80, width: 1500, height: 900, maximized: true });
  assert.deepEqual(fitBounds({ x: 2400, y: 200, width: 1200, height: 800 }, screens), { x: 2400, y: 200, width: 1200, height: 800, maximized: false });
  // The second screen is gone: the size is kept, the position is not.
  assert.deepEqual(fitBounds({ x: 2400, y: 200, width: 1200, height: 800 }, [screens[0]]), { width: 1200, height: 800, maximized: false });
  assert.deepEqual(fitBounds({ x: -5000, y: -5000, width: 1200, height: 800 }, screens), { width: 1200, height: 800, maximized: false });
  // Never smaller than the minimum, never larger than the largest screen, and junk is ignored.
  assert.deepEqual(fitBounds({ width: 10, height: 10 }, screens), { ...MIN_SIZE, maximized: false });
  assert.deepEqual(fitBounds({ width: 9000, height: 9000 }, screens), { width: 2560, height: 1400, maximized: false });
  assert.deepEqual(fitBounds({ x: "left", y: {}, width: "wide", height: null, maximized: "yes" }, screens), { ...DEFAULT_SIZE, maximized: false });
  assert.deepEqual(fitBounds({ x: 10, y: 10, width: 1200, height: 800 }, []), { width: 1200, height: 800, maximized: false });
});
