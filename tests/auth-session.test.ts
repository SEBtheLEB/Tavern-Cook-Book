import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  createSessionCookie,
  createSessionToken,
  readSession,
  readSessionToken,
  verifyGoogleIdToken,
  verifyRequestIdentity
} from "../server/authSession.js";
import { handleSessionRequest, type SessionDeps } from "../server/sessionBackend.js";
import {
  EDITOR,
  fixedTeamAccess,
  installFetchGuard,
  jsonResponse,
  STRANGER,
  TEST_SESSION_SECRET,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

const DAY = 24 * 60 * 60 * 1000;
let guard: ReturnType<typeof installFetchGuard>;

before(() => {
  useTestSessionSecret();
  // Google's token check is the only network call these routes make; answer it locally.
  guard = installFetchGuard((url) => {
    if (!url.startsWith("https://oauth2.googleapis.com/tokeninfo")) return undefined;
    const credential = new URL(url).searchParams.get("id_token") || "";
    const email = credential.startsWith("google-for:") ? credential.slice("google-for:".length) : "";
    return email
      ? jsonResponse(200, { email, email_verified: "true", aud: "55508806253-p292f7oom6s1do0f9er1unfhi0mjjaen.apps.googleusercontent.com" })
      : jsonResponse(400, { error: "invalid_token" });
  });
});
after(() => guard.restore());

const cookieHeader = (setCookie: string) => ({ cookie: setCookie.split(";")[0] });
const deps: SessionDeps = {
  verifyGoogle: verifyGoogleIdToken,
  resolveRole: (email) => fixedTeamAccess().resolve(email)
};
const session = (method: string, headers: Record<string, string>, url = "/api/session") => (
  handleSessionRequest({ method, url, headers }, deps)
);

test("a desktop session token round trips with its account id", () => {
  const now = Date.UTC(2026, 11, 1);
  const { token, expiresAt } = createSessionToken(" Editor@Team.Test ", { accountId: "acct-123", now });
  assert.match(token, /^tcs1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.equal(expiresAt, new Date(now + 30 * DAY).toISOString(), "30 days");
  assert.deepEqual(readSessionToken(token, now + DAY), {
    email: "editor@team.test",
    expiresAt: now + 30 * DAY,
    accountId: "acct-123",
    kind: "desktop"
  });
  assert.equal(readSessionToken(createSessionToken(EDITOR, { now }).token, now)?.accountId, undefined);
});

test("a tampered token is refused", () => {
  const { token } = createSessionToken(EDITOR);
  const [prefix, payload, signature] = token.split(".");
  const forgedPayload = Buffer.from(JSON.stringify({ email: "stlprodz1101@gmail.com", expiresAt: Date.now() + DAY, kind: "desktop" })).toString("base64url");

  assert.equal(readSessionToken(`${prefix}.${forgedPayload}.${signature}`), null, "payload swapped");
  assert.equal(readSessionToken(`${prefix}.${payload}.${signature.slice(0, -2)}xx`), null, "signature changed");
  assert.equal(readSessionToken(`${prefix}.${payload}`), null, "signature missing");
  assert.equal(readSessionToken(`tcs2.${payload}.${signature}`), null, "other prefix");
  assert.equal(readSessionToken(`${token}.extra`), null);
  assert.equal(readSessionToken(""), null);

  // Signed with a different secret.
  const otherSignature = createHmac("sha256", "another-secret").update(`tcs1.${payload}`).digest("base64url");
  assert.equal(readSessionToken(`tcs1.${payload}.${otherSignature}`), null);
});

test("a token expires after 30 days", () => {
  const now = Date.UTC(2026, 11, 1);
  const { token } = createSessionToken(EDITOR, { now });
  assert.ok(readSessionToken(token, now + 30 * DAY - 1));
  assert.equal(readSessionToken(token, now + 30 * DAY), null);
  assert.equal(readSessionToken(token, now + 31 * DAY), null);
});

test("a cookie written before desktop tokens existed still verifies", () => {
  // Exactly what the previous createSessionCookie produced: {email, expiresAt}, HMAC over the bare payload.
  const payload = Buffer.from(JSON.stringify({ email: EDITOR, expiresAt: Date.now() + DAY }), "utf8").toString("base64url");
  const signature = createHmac("sha256", TEST_SESSION_SECRET).update(payload).digest("base64url");
  const oldCookie = `other=1; tavern_cookbook_session=${payload}.${signature}`;
  assert.equal(readSession({ cookie: oldCookie })?.email, EDITOR);

  const freshCookie = cookieHeader(createSessionCookie(EDITOR));
  assert.equal(readSession(freshCookie)?.email, EDITOR);
  assert.equal(readSession({ cookie: `tavern_cookbook_session=${payload}.${signature}x` }), null);
});

test("a cookie value is not a token and a token is not a cookie", () => {
  const cookieValue = createSessionCookie(EDITOR).split(";")[0].split("=")[1];
  assert.equal(readSessionToken(`tcs1.${cookieValue}`), null);
  const [, payload, signature] = createSessionToken(EDITOR).token.split(".");
  assert.equal(readSession({ cookie: `tavern_cookbook_session=${payload}.${signature}` }), null);
});

test("Bearer accepts a session token without asking Google", async () => {
  const callsBefore = guard.calls.length;
  const { token } = createSessionToken(EDITOR, { accountId: "acct-9" });
  assert.deepEqual(await verifyRequestIdentity({ authorization: `Bearer ${token}` }), {
    ok: true,
    email: EDITOR,
    accountId: "acct-9",
    via: "token"
  });

  const refused = await verifyRequestIdentity({ authorization: `Bearer ${token.slice(0, -3)}abc` });
  assert.equal(refused.ok, false);
  assert.equal(!refused.ok && refused.status, 401);
  // A bad token is refused outright; it does not fall back to a cookie that happens to be there.
  const withCookie = await verifyRequestIdentity({ authorization: "Bearer tcs1.bad.bad", ...cookieHeader(createSessionCookie(VIEWER)) });
  assert.equal(withCookie.ok, false);
  assert.equal(guard.calls.length, callsBefore, "no network call for session tokens");
});

test("Bearer still accepts a Google credential, and the cookie still works", async () => {
  const google = await verifyRequestIdentity({ authorization: `Bearer google-for:${EDITOR}` });
  assert.equal(google.ok && google.email, EDITOR);
  assert.equal(google.ok && google.via, "google");
  assert.equal((await verifyRequestIdentity({ authorization: "Bearer not-a-real-credential" })).ok, false);

  const cookie = await verifyRequestIdentity(cookieHeader(createSessionCookie(VIEWER)));
  assert.equal(cookie.ok && cookie.email, VIEWER);
  assert.equal(cookie.ok && cookie.via, "cookie");
  const anonymous = await verifyRequestIdentity({});
  assert.equal(!anonymous.ok && anonymous.status, 401);
});

test("POST /api/session starts the browser session and reports the server-side role", async () => {
  const member = await session("POST", { authorization: `Bearer google-for:${EDITOR}` });
  assert.equal(member.status, 200);
  assert.deepEqual(member.body, { ok: true, email: EDITOR, role: "editor", accessChecked: true });
  assert.match(member.setCookie || "", /^tavern_cookbook_session=.+HttpOnly/);

  // Today's behaviour is kept: a verified Google account gets a session, and role null tells the app to refuse it.
  const stranger = await session("POST", { authorization: `Bearer google-for:${STRANGER}` });
  assert.equal(stranger.status, 200);
  assert.deepEqual(stranger.body, { ok: true, email: STRANGER, role: null, accessChecked: true });

  const bad = await session("POST", { authorization: "Bearer nonsense" });
  assert.equal(bad.status, 401);
  assert.equal(bad.setCookie, undefined);
});

test("GET /api/session answers the role for a cookie or a desktop token", async () => {
  const cookie = cookieHeader(createSessionCookie(VIEWER));
  const fromCookie = await session("GET", cookie);
  assert.deepEqual(fromCookie.body, { ok: true, email: VIEWER, role: "viewer", accessChecked: true });
  assert.ok(fromCookie.setCookie, "the cookie is refreshed");

  const { token, expiresAt } = createSessionToken(EDITOR, { accountId: "acct-4" });
  const fromToken = await session("GET", { authorization: `Bearer ${token}` });
  assert.deepEqual(fromToken.body, { ok: true, email: EDITOR, role: "editor", accessChecked: true, accountId: "acct-4", expiresAt });
  assert.equal(fromToken.setCookie, undefined);

  assert.equal((await session("GET", {})).status, 401);
  assert.equal((await session("GET", { authorization: "Bearer tcs1.x.y" })).status, 401);
});

test("POST /api/session?mode=desktop answers a token and sets no cookie", async () => {
  const result = await session("POST", { authorization: `Bearer google-for:${EDITOR}` }, "/api/session?mode=desktop");
  assert.equal(result.status, 200);
  assert.equal(result.setCookie, undefined);
  const body = result.body as { ok: boolean; email: string; role: string; token: string; expiresAt: string };
  assert.deepEqual(Object.keys(body).sort(), ["email", "expiresAt", "ok", "role", "token"]);
  assert.equal(body.role, "editor");
  assert.equal(readSessionToken(body.token)?.email, EDITOR);
  const lifetime = Date.parse(body.expiresAt) - Date.now();
  assert.ok(lifetime > 29.9 * DAY && lifetime <= 30 * DAY);

  // The token works as Bearer on the next request.
  const identity = await verifyRequestIdentity({ authorization: `Bearer ${body.token}` });
  assert.equal(identity.ok && identity.email, EDITOR);
});

test("a desktop token is not handed to someone outside the team, or in exchange for another token", async () => {
  const stranger = await session("POST", { authorization: `Bearer google-for:${STRANGER}` }, "/api/session?mode=desktop");
  assert.equal(stranger.status, 403);
  assert.equal((stranger.body as { token?: string }).token, undefined);

  const { token } = createSessionToken(EDITOR);
  const renewed = await session("POST", { authorization: `Bearer ${token}` }, "/api/session?mode=desktop");
  assert.equal(renewed.status, 401, "a session token cannot mint a new one; that takes a Google sign-in");
});

test("DELETE /api/session clears the cookie", async () => {
  const result = await session("DELETE", {});
  assert.equal(result.status, 200);
  assert.match(result.setCookie || "", /Max-Age=0/);
});

test("the development secret signs nothing in production or on Vercel", async () => {
  const { isSessionConfigured } = await import("../server/authSession.js");
  const names = ["TAVERN_SESSION_SECRET", "NODE_ENV", "VERCEL"] as const;
  const saved = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  const withEnv = (values: Partial<Record<typeof names[number], string>>) => {
    for (const name of names) {
      if (values[name] === undefined) delete process.env[name];
      else process.env[name] = values[name];
    }
  };
  try {
    // Local development: the built-in secret keeps sessions working without any setup.
    withEnv({});
    assert.equal(isSessionConfigured(), true);
    const local = createSessionToken(EDITOR).token;
    assert.equal(readSessionToken(local)?.email, EDITOR);
    withEnv({ NODE_ENV: "development" });
    assert.equal(isSessionConfigured(), true);

    // Any deployment without its own secret has no sessions at all, and a token signed with
    // the public development secret is worth nothing there.
    for (const deployed of [{ NODE_ENV: "production" }, { VERCEL: "1" }, { VERCEL: "1", NODE_ENV: "development" }, { VERCEL: "1", NODE_ENV: "production" }]) {
      withEnv(deployed);
      const label = JSON.stringify(deployed);
      assert.equal(isSessionConfigured(), false, label);
      assert.equal(readSessionToken(local), null, label);
      assert.equal(readSession({ cookie: "tavern_session=anything.at-all" }), null, label);
      assert.throws(() => createSessionToken(EDITOR), /TAVERN_SESSION_SECRET/, label);
      assert.throws(() => createSessionCookie(EDITOR), /TAVERN_SESSION_SECRET/, label);
      assert.deepEqual(await session("GET", { authorization: `Bearer ${local}` }), { status: 503, body: { ok: false, error: "Secure Cookbook sessions are not configured." } }, label);
      assert.equal((await verifyRequestIdentity({ authorization: `Bearer ${local}` })).ok, false, label);
    }

    // With its own secret a Vercel deployment works, and still refuses the development token.
    withEnv({ VERCEL: "1", NODE_ENV: "production", TAVERN_SESSION_SECRET: TEST_SESSION_SECRET });
    assert.equal(isSessionConfigured(), true);
    assert.equal(readSessionToken(createSessionToken(EDITOR).token)?.email, EDITOR);
    assert.equal(readSessionToken(local), null);
  } finally {
    withEnv(saved as Partial<Record<typeof names[number], string>>);
  }
});
