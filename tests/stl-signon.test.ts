import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  createLinkToken,
  createSessionCookie,
  createSessionToken,
  readLinkToken,
  readSession,
  readSessionToken,
  verifyGoogleIdToken
} from "../server/authSession.js";
import { handleChangesRequest, type AccountLink, type ChangeStore } from "../server/changeRequests.js";
import {
  handleSessionRequest,
  LINK_TAKEN_ERROR,
  LINK_TOKEN_ERROR,
  LINKED_MEMBER_GONE_ERROR,
  SIGNON_RATE_ERROR,
  SIGNON_STORE_ERROR,
  type SessionDeps
} from "../server/sessionBackend.js";
import {
  createSignOnRateLimiter,
  DEFAULT_STL_SIGNON_EXCHANGE_URL,
  exchangeSignOnTicket,
  STL_SIGNON_NOT_CONFIGURED_ERROR,
  stlSignOnConfig,
  validateSignOnClaims
} from "../server/stlSignOn.js";
import { NOT_A_MEMBER_ERROR } from "../server/teamAccess.js";
import {
  EDITOR,
  fixedAuthorizer,
  fixedTeamAccess,
  FREELANCER,
  installFetchGuard,
  jsonResponse,
  MAIN_ADMIN,
  STRANGER,
  teamSettingsPayload,
  TEST_SESSION_SECRET,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

// Nothing here may reach the network: the STL service is a function, Google is never asked.
let guard: ReturnType<typeof installFetchGuard>;
before(() => {
  useTestSessionSecret();
  guard = installFetchGuard();
});
after(() => guard.restore());

const NOW = Date.UTC(2026, 11, 1, 12, 0, 0);
const MINUTE = 60_000;
const TICKET = "launcher-ticket.0123456789abcdefABCDEF_-";
const ACCOUNT = "3f0c2a52-1d9b-4c66-9d5e-0b1a7c2d9e10";
const OTHER_ACCOUNT = "9b1d7c10-0000-4abc-8def-1234567890ab";
// A test-only value. It signs nothing and opens nothing anywhere else.
const SIGNON_ENV = { TAVERN_STL_SIGNON_SECRET: "test-only-signon-secret" } as NodeJS.ProcessEnv;

const claims = (overrides: Record<string, unknown> = {}) => ({
  iss: "https://stlproductionz.io",
  aud: "tavern-cook-book",
  sub: ACCOUNT,
  email: EDITOR,
  emailVerified: true,
  name: "Edie From The Launcher",
  picture: "https://stlproductionz.io/avatars/edie.png",
  channel: "stable",
  iat: Math.floor(NOW / 1000) - 5,
  exp: Math.floor(NOW / 1000) + 60,
  jti: "ticket-1",
  ...overrides
});

interface UpstreamCall { url: string; authorization: string; body: Record<string, unknown>; redirect: string }

/** A stand-in for the STL service's `app.signon.exchange`. */
function upstream(answer: (call: UpstreamCall) => Response | Promise<Response>) {
  const calls: UpstreamCall[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = (init?.headers || {}) as Record<string, string>;
    const call = { url: String(input), authorization: headers.Authorization || "", body: JSON.parse(String(init?.body || "{}")), redirect: String(init?.redirect || "") };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { calls, fetchImpl };
}
const exchange = (answer: Parameters<typeof upstream>[0], env: NodeJS.ProcessEnv = SIGNON_ENV, ticket = TICKET) => {
  const service = upstream(answer);
  return exchangeSignOnTicket(ticket, { fetch: service.fetchImpl, env, now: () => NOW }).then((result) => ({ result, calls: service.calls }));
};

function memoryLinks() {
  const links = new Map<string, AccountLink>();
  const store = {
    getAccountLink: async (accountId: string) => links.get(accountId) ?? null,
    putAccountLink: async (link: AccountLink) => { links.set(link.accountId, link); },
    deleteAccountLink: async (accountId: string) => links.delete(accountId)
  } as unknown as ChangeStore;
  return { links, store };
}

let links: Map<string, AccountLink>;
let store: ChangeStore;
let exchanged: string[];
let team: unknown;
beforeEach(() => {
  ({ links, store } = memoryLinks());
  exchanged = [];
  team = teamSettingsPayload();
});

/** `/api/session` over a fixed team, an in-memory link store and a scripted STL service. */
function sessionApi(upstreamClaims: Record<string, unknown> | Response = claims(), overrides: Partial<SessionDeps> = {}) {
  const deps: SessionDeps = {
    verifyGoogle: verifyGoogleIdToken,
    resolveRole: (email) => fixedTeamAccess(team).resolve(email),
    exchangeTicket: (ticket) => {
      exchanged.push(ticket);
      return exchangeSignOnTicket(ticket, {
        env: SIGNON_ENV,
        now: () => NOW,
        fetch: (async () => (upstreamClaims instanceof Response ? upstreamClaims.clone() : jsonResponse(200, upstreamClaims))) as typeof fetch
      });
    },
    linkStore: () => store,
    allowSignOn: () => true,
    now: () => NOW,
    ...overrides
  };
  return (method: string, url: string, headers: Record<string, string> = {}, body: unknown = {}) => (
    handleSessionRequest({ method, url, headers, body, remoteAddress: "203.0.113.7" }, deps)
  );
}
const cookieHeader = (setCookie: string | undefined) => ({ cookie: String(setCookie || "").split(";")[0] });
type Answer = Record<string, any>;

// ---- Ticket exchange ---------------------------------------------------------------------------

test("a ticket is exchanged server to server with the secret, the app id and the ticket", async () => {
  const { result, calls } = await exchange(() => jsonResponse(200, claims()));
  assert.equal(result.ok, true);
  assert.deepEqual(calls, [{
    url: DEFAULT_STL_SIGNON_EXCHANGE_URL,
    authorization: "Bearer test-only-signon-secret",
    body: { action: "app.signon.exchange", appId: "tavern-cook-book", ticket: TICKET },
    redirect: "error"
  }]);
  assert.deepEqual(result.ok && result.claims, {
    issuer: "https://stlproductionz.io",
    accountId: ACCOUNT,
    email: EDITOR,
    emailVerified: true,
    name: "Edie From The Launcher",
    picture: "https://stlproductionz.io/avatars/edie.png",
    channel: "stable",
    expiresAt: NOW + MINUTE,
    ticketId: "ticket-1"
  });
});

test("claims are accepted under `claims`, with snake case email_verified and an audience list", async () => {
  const { result } = await exchange(() => jsonResponse(200, { ok: true, claims: claims({ emailVerified: undefined, email_verified: true, aud: ["other", "tavern-cook-book"], email: " Editor@Team.Test " }) }));
  assert.equal(result.ok && result.claims.email, EDITOR);
  assert.equal(result.ok && result.claims.emailVerified, true);
  // Only a real `true` counts as verified, and never without an email.
  assert.equal((await exchange(() => jsonResponse(200, claims({ emailVerified: "true" })))).result.ok && true, true);
  const loose = (await exchange(() => jsonResponse(200, claims({ emailVerified: "true" })))).result;
  assert.equal(loose.ok && loose.claims.emailVerified, false);
  const noEmail = (await exchange(() => jsonResponse(200, claims({ email: "", emailVerified: true })))).result;
  assert.equal(noEmail.ok && noEmail.claims.emailVerified, false);
});

test("a ticket for another audience, an expired one, or one from another issuer is refused", async () => {
  for (const [bad, reason] of [
    [{ aud: "stl-architect" }, "audience"],
    [{ aud: undefined }, "audience"],
    [{ exp: Math.floor(NOW / 1000) - 1 }, "expired"],
    [{ exp: Math.floor(NOW / 1000) }, "expired"],
    [{ exp: undefined }, "expired"],
    [{ exp: "soon" }, "expired"],
    [{ iss: "https://evil.example" }, "issuer"],
    [{ iss: "http://stlproductionz.io" }, "issuer"],
    [{ iss: "https://stlproductionz.io.evil.example" }, "issuer"],
    [{ iss: undefined }, "issuer"],
    [{ sub: "not-a-uuid" }, "subject"],
    [{ sub: "../../escape" }, "subject"],
    [{ sub: undefined }, "subject"],
    [{ iat: Math.floor(NOW / 1000) + 3600 }, "claims"]
  ] as const) {
    const { result } = await exchange(() => jsonResponse(200, claims(bad)));
    assert.equal(result.ok, false, JSON.stringify(bad));
    assert.equal(!result.ok && result.status, 401, JSON.stringify(bad));
    assert.equal(!result.ok && result.reason, reason, JSON.stringify(bad));
  }
  // A trailing slash on the issuer is the same issuer; milliseconds are accepted for exp.
  assert.equal((await exchange(() => jsonResponse(200, claims({ iss: "https://stlproductionz.io/" })))).result.ok, true);
  assert.equal((await exchange(() => jsonResponse(200, claims({ exp: NOW + MINUTE })))).result.ok, true);
});

test("without the secret sign-on is not configured, and the STL service is never called", async () => {
  for (const env of [{}, { TAVERN_STL_SIGNON_SECRET: "  " }, { ...SIGNON_ENV, TAVERN_STL_SIGNON_EXCHANGE_URL: "http://stlproductionz.io/api/studio" }, { ...SIGNON_ENV, TAVERN_STL_SIGNON_EXCHANGE_URL: "not a url" }] as NodeJS.ProcessEnv[]) {
    const { result, calls } = await exchange(() => jsonResponse(200, claims()), env);
    assert.deepEqual(result, { ok: false, status: 503, error: STL_SIGNON_NOT_CONFIGURED_ERROR, reason: "not-configured" });
    assert.equal(calls.length, 0);
  }
  assert.equal(stlSignOnConfig({}).configured, false);
  assert.equal(stlSignOnConfig(SIGNON_ENV).configured, true);
});

test("the exchange address and issuer come from the environment", async () => {
  const env = { ...SIGNON_ENV, TAVERN_STL_SIGNON_EXCHANGE_URL: "http://127.0.0.1:4010/api/studio", TAVERN_STL_SIGNON_ISSUER: "https://staging.stlproductionz.io" } as NodeJS.ProcessEnv;
  const staged = await exchange(() => jsonResponse(200, claims({ iss: "https://staging.stlproductionz.io" })), env);
  assert.equal(staged.result.ok, true);
  assert.equal(staged.calls[0].url, "http://127.0.0.1:4010/api/studio");
  const production = await exchange(() => jsonResponse(200, claims()), env);
  assert.equal(!production.result.ok && production.result.reason, "issuer");
});

test("an upstream failure is a 502, a refusal is a 401, and neither leaks what the service said", async () => {
  const down = await exchange(() => { throw new Error("getaddrinfo ENOTFOUND stlproductionz.io"); });
  assert.equal(!down.result.ok && down.result.status, 502);
  assert.equal(!down.result.ok && down.result.reason, "upstream");

  for (const status of [500, 502, 503, 429]) {
    const result = (await exchange(() => jsonResponse(status, { error: "internal detail" }))).result;
    assert.equal(!result.ok && result.status, 502, String(status));
    assert.doesNotMatch(!result.ok ? result.error : "", /internal detail/);
  }
  for (const status of [400, 401, 403, 404, 410]) {
    const result = (await exchange(() => jsonResponse(status, { error: "ticket already used by acct 123" }))).result;
    assert.equal(!result.ok && result.status, 401, String(status));
    assert.equal(!result.ok && result.reason, "refused");
    assert.doesNotMatch(!result.ok ? result.error : "", /acct 123/);
  }
  const notJson = (await exchange(() => new Response("<html>gateway</html>", { status: 200 }))).result;
  assert.equal(!notJson.ok && notJson.status, 502);
  const saidNo = (await exchange(() => jsonResponse(200, { ok: false, error: "unknown ticket" }))).result;
  assert.equal(!saidNo.ok && saidNo.status, 401);
});

test("a ticket that is not ticket shaped is refused before any call", async () => {
  for (const bad of ["", "short", "has spaces in it which is wrong", `${"x".repeat(5000)}`, "line\nbreak-0123456789abcdef"]) {
    const { result, calls } = await exchange(() => jsonResponse(200, claims()), SIGNON_ENV, bad);
    assert.equal(!result.ok && result.status, 400, bad.slice(0, 20));
    assert.equal(calls.length, 0);
  }
  assert.equal(validateSignOnClaims(null, { issuer: "https://stlproductionz.io", now: NOW }).ok, false);
  assert.equal(validateSignOnClaims([claims()], { issuer: "https://stlproductionz.io", now: NOW }).ok, false);
});

// ---- Link tokens -------------------------------------------------------------------------------

test("a link token round trips, expires after 15 minutes and cannot be altered", () => {
  const { token, expiresAt } = createLinkToken({ accountId: ACCOUNT, name: "Edie From The Launcher" }, { now: NOW });
  assert.match(token, /^tcl1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  assert.equal(expiresAt, new Date(NOW + 15 * MINUTE).toISOString());
  assert.deepEqual(readLinkToken(token, NOW + MINUTE), { accountId: ACCOUNT, name: "Edie From The Launcher", expiresAt: NOW + 15 * MINUTE });
  assert.ok(readLinkToken(token, NOW + 15 * MINUTE - 1));
  assert.equal(readLinkToken(token, NOW + 15 * MINUTE), null, "expired");

  const [prefix, payload, signature] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ kind: "link", sub: OTHER_ACCOUNT, name: "", expiresAt: NOW + 15 * MINUTE })).toString("base64url");
  assert.equal(readLinkToken(`${prefix}.${forged}.${signature}`, NOW), null, "payload swapped");
  assert.equal(readLinkToken(`${prefix}.${payload}.${signature.slice(0, -2)}xx`, NOW), null, "signature changed");
  assert.equal(readLinkToken(`${prefix}.${payload}`, NOW), null);
  assert.equal(readLinkToken("", NOW), null);
  const otherSecret = createHmac("sha256", "another-secret").update(`tcl1.${payload}`).digest("base64url");
  assert.equal(readLinkToken(`tcl1.${payload}.${otherSecret}`, NOW), null);
  // Signed with the right secret but without the prefix (as a cookie would be): still refused.
  const bare = createHmac("sha256", TEST_SESSION_SECRET).update(payload).digest("base64url");
  assert.equal(readLinkToken(`tcl1.${payload}.${bare}`, NOW), null);
  assert.throws(() => createLinkToken({ accountId: "../../escape" }), /account id/);
});

test("a link token is not a session, and a session is not a link token", () => {
  const { token } = createLinkToken({ accountId: ACCOUNT, name: "Edie" });
  const [, payload, signature] = token.split(".");
  assert.equal(readSessionToken(token), null);
  assert.equal(readSessionToken(`tcs1.${payload}.${signature}`), null);
  assert.equal(readSession({ cookie: `tavern_cookbook_session=${payload}.${signature}` }), null);
  assert.equal(readLinkToken(createSessionToken(EDITOR, { accountId: ACCOUNT }).token), null);
  const cookieValue = createSessionCookie(EDITOR, { accountId: ACCOUNT }).split(";")[0].split("=")[1];
  assert.equal(readLinkToken(`tcl1.${cookieValue}`), null);
});

// ---- POST /api/session?mode=signon -------------------------------------------------------------

test("a verified STL email that is on the team is linked and signed in at once", async () => {
  const api = sessionApi();
  const result = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true, email: EDITOR, role: "editor", accessChecked: true, name: "Edie Editor", accountId: ACCOUNT, linked: true });
  assert.deepEqual(exchanged, [TICKET]);
  assert.deepEqual(links.get(ACCOUNT), { accountId: ACCOUNT, email: EDITOR, name: "Edie From The Launcher", linkedAt: new Date(NOW).toISOString() });

  // The normal session cookie, now carrying the STL account.
  assert.match(result.setCookie || "", /^tavern_cookbook_session=.+; Path=\/; HttpOnly; SameSite=Lax/);
  const cookie = cookieHeader(result.setCookie);
  assert.deepEqual({ email: readSession(cookie)?.email, accountId: readSession(cookie)?.accountId }, { email: EDITOR, accountId: ACCOUNT });

  // GET /api/session answers the account id and keeps it in the refreshed cookie.
  const current = await api("GET", "/api/session", cookie);
  assert.deepEqual(current.body, { ok: true, email: EDITOR, role: "editor", accessChecked: true, accountId: ACCOUNT });
  assert.equal(readSession(cookieHeader(current.setCookie))?.accountId, ACCOUNT);

  // /api/changes `info` reports it for the same cookie.
  const info = await handleChangesRequest({ method: "GET", url: "/api/changes?action=info", headers: cookie, body: {} }, {
    store, authorize: fixedAuthorizer(), projects: ["tales-of-the-tavern"]
  });
  assert.equal((info.body as Answer).user.accountId, ACCOUNT);
  assert.equal((info.body as Answer).user.email, EDITOR);
});

test("a linked STL account signs in as its linked member, whatever its own email says", async () => {
  links.set(ACCOUNT, { accountId: ACCOUNT, email: FREELANCER, name: "Fran", linkedAt: "2026-11-30T00:00:00.000Z" });
  const api = sessionApi(claims({ email: STRANGER, emailVerified: false, name: "Someone Else" }));
  const result = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true, email: FREELANCER, role: "freelancer", accessChecked: true, name: "Fran Freelancer", accountId: ACCOUNT, linked: true });
  assert.equal(readSession(cookieHeader(result.setCookie))?.email, FREELANCER);
  assert.equal(links.get(ACCOUNT)?.email, FREELANCER, "the link is not rewritten");
});

test("a link to someone who left the team signs nobody in", async () => {
  links.set(ACCOUNT, { accountId: ACCOUNT, email: "gone@team.test", name: "Gone", linkedAt: "2026-11-30T00:00:00.000Z" });
  // Their STL email is a current member, but the link decides: it is not silently re-pointed.
  const result = await sessionApi()("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(result.status, 403);
  assert.deepEqual(result.body, { ok: false, error: LINKED_MEMBER_GONE_ERROR });
  assert.equal(result.setCookie, undefined);
  assert.equal(links.get(ACCOUNT)?.email, "gone@team.test");
});

test("anyone else gets needsLink and a link token, and no session", async () => {
  for (const [label, upstreamClaims, name] of [
    ["team email, not verified", claims({ emailVerified: false }), "Edie From The Launcher"],
    ["verified, not on the team", claims({ email: STRANGER }), "Edie From The Launcher"],
    ["no email at all", claims({ email: undefined, emailVerified: undefined, name: "" }), ""]
  ] as const) {
    const result = await sessionApi(upstreamClaims)("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
    const body = result.body as Answer;
    assert.equal(result.status, 200, label);
    assert.deepEqual(Object.keys(body).sort(), ["account", "linkToken", "linkTokenExpiresAt", "needsLink", "ok"], label);
    assert.equal(body.ok, false, label);
    assert.equal(body.needsLink, true, label);
    assert.deepEqual(body.account, { name }, label);
    assert.equal(body.linkTokenExpiresAt, new Date(NOW + 15 * MINUTE).toISOString(), label);
    assert.deepEqual(readLinkToken(body.linkToken, NOW), { accountId: ACCOUNT, name, expiresAt: NOW + 15 * MINUTE }, label);
    assert.equal(result.setCookie, undefined, label);
    assert.equal(links.size, 0, label);
  }
});

test("sign-on answers what the exchange answered when it fails, and sets no cookie", async () => {
  const notConfigured = await sessionApi(claims(), {
    exchangeTicket: (ticket) => exchangeSignOnTicket(ticket, { env: {}, fetch: (async () => { throw new Error("must not be called"); }) as typeof fetch })
  })("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(notConfigured.status, 503);
  assert.deepEqual(notConfigured.body, { ok: false, error: STL_SIGNON_NOT_CONFIGURED_ERROR });

  const upstreamDown = await sessionApi(jsonResponse(500, { error: "boom" }))("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(upstreamDown.status, 502);
  const refused = await sessionApi(jsonResponse(401, { error: "used" }))("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(refused.status, 401);
  const wrongAudience = await sessionApi(claims({ aud: "stl-architect" }))("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(wrongAudience.status, 401);
  for (const result of [notConfigured, upstreamDown, refused, wrongAudience]) {
    assert.equal(result.setCookie, undefined);
    assert.equal((result.body as Answer).ok, false);
  }
  assert.equal(links.size, 0);
});

test("sign-on needs a ticket, a place to keep links, and a team list it could read", async () => {
  for (const body of [{}, { ticket: "" }, { ticket: 42 }, { ticket: "too short" }, null, "ticket"]) {
    const result = await sessionApi()("POST", "/api/session?mode=signon", {}, body);
    assert.equal(result.status, 400, JSON.stringify(body));
  }
  assert.deepEqual(exchanged, [], "nothing unreadable is sent to the STL service");

  const noStore = await sessionApi(claims(), { linkStore: () => null })("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(noStore.status, 503);
  assert.deepEqual(noStore.body, { ok: false, error: SIGNON_STORE_ERROR });

  // The team list cannot be read: a member's email cannot be confirmed, so nobody is signed in or linked.
  const unchecked = await sessionApi(claims(), { resolveRole: async () => ({ role: null, label: "", checked: false }) })("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(unchecked.status, 503);
  assert.equal(unchecked.setCookie, undefined);
  assert.equal(links.size, 0);
});

test("sign-on and linking are rate limited per caller, before anything else happens", async () => {
  let clock = NOW;
  const limiter = createSignOnRateLimiter({ limit: 3, windowMs: MINUTE, now: () => clock });
  assert.deepEqual([1, 2, 3, 4].map(() => limiter.consume("203.0.113.7")), [true, true, true, false]);
  assert.equal(limiter.consume("198.51.100.2"), true, "another caller is not affected");
  clock += MINUTE;
  assert.equal(limiter.consume("203.0.113.7"), true, "the window passes");

  const api = sessionApi(claims(), { allowSignOn: () => false });
  const signOn = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(signOn.status, 429);
  assert.deepEqual(signOn.body, { ok: false, error: SIGNON_RATE_ERROR });
  assert.deepEqual(exchanged, []);
  assert.equal((await api("POST", "/api/session?mode=link", {}, { linkToken: "x" })).status, 429);

  // The limit is counted per forwarded address when the platform sends one.
  const seen: string[] = [];
  const counting: Partial<SessionDeps> = { allowSignOn: (caller) => { seen.push(caller); return true; } };
  await sessionApi(claims(), counting)("POST", "/api/session?mode=signon", { "x-forwarded-for": "198.51.100.9, 10.0.0.1" }, { ticket: TICKET });
  await sessionApi(claims(), counting)("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.deepEqual(seen, ["198.51.100.9", "203.0.113.7"]);
});

// ---- POST /api/session?mode=link ---------------------------------------------------------------

test("after one Google sign-in the STL account is linked, and the Launcher then signs straight in", async () => {
  // An STL account whose own email is not on the team.
  const api = sessionApi(claims({ email: "edie.personal@elsewhere.test" }));
  const first = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  const { linkToken } = first.body as Answer;
  assert.equal((first.body as Answer).needsLink, true);

  // Linking needs a signed-in team member.
  const anonymous = await api("POST", "/api/session?mode=link", {}, { linkToken });
  assert.equal(anonymous.status, 401);
  const stranger = await api("POST", "/api/session?mode=link", cookieHeader(createSessionCookie(STRANGER)), { linkToken });
  assert.equal(stranger.status, 403);
  assert.deepEqual(stranger.body, { ok: false, error: NOT_A_MEMBER_ERROR });
  assert.equal(links.size, 0);

  // The member who just signed in with Google (their browser session cookie).
  const linked = await api("POST", "/api/session?mode=link", cookieHeader(createSessionCookie(EDITOR)), { linkToken });
  assert.equal(linked.status, 200);
  assert.deepEqual(linked.body, { ok: true, email: EDITOR, role: "editor", accessChecked: true, name: "Edie Editor", accountId: ACCOUNT, linked: true });
  assert.deepEqual(links.get(ACCOUNT), { accountId: ACCOUNT, email: EDITOR, name: "Edie From The Launcher", linkedAt: new Date(NOW).toISOString() });
  assert.equal(readSession(cookieHeader(linked.setCookie))?.accountId, ACCOUNT, "the session now carries the STL account");

  // From then on the Launcher's ticket is enough.
  const next = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal(next.status, 200);
  assert.equal((next.body as Answer).email, EDITOR);
  assert.equal((next.body as Answer).linked, true);
  assert.equal(readSession(cookieHeader(next.setCookie))?.email, EDITOR);
});

test("a link token that is expired, altered or missing links nothing", async () => {
  const api = sessionApi();
  const member = cookieHeader(createSessionCookie(EDITOR));
  const expired = createLinkToken({ accountId: ACCOUNT, name: "Edie" }, { now: NOW - 16 * MINUTE }).token;
  const fresh = createLinkToken({ accountId: ACCOUNT, name: "Edie" }, { now: NOW }).token;
  const [prefix, , signature] = fresh.split(".");
  const altered = `${prefix}.${Buffer.from(JSON.stringify({ kind: "link", sub: OTHER_ACCOUNT, name: "", expiresAt: NOW + MINUTE })).toString("base64url")}.${signature}`;
  for (const [label, body] of [["expired", { linkToken: expired }], ["altered", { linkToken: altered }], ["missing", {}], ["a session token", { linkToken: createSessionToken(EDITOR).token }]] as const) {
    const result = await api("POST", "/api/session?mode=link", member, body);
    assert.equal(result.status, 401, label);
    assert.deepEqual(result.body, { ok: false, error: LINK_TOKEN_ERROR }, label);
    assert.equal(result.setCookie, undefined, label);
  }
  assert.equal(links.size, 0);
});

test("an STL account already linked to someone else is not re-linked, and linking twice is harmless", async () => {
  const api = sessionApi();
  const linkToken = createLinkToken({ accountId: ACCOUNT, name: "Edie" }, { now: NOW }).token;
  links.set(ACCOUNT, { accountId: ACCOUNT, email: FREELANCER, name: "Fran", linkedAt: "2026-11-30T00:00:00.000Z" });

  const taken = await api("POST", "/api/session?mode=link", cookieHeader(createSessionCookie(EDITOR)), { linkToken });
  assert.equal(taken.status, 409);
  assert.deepEqual(taken.body, { ok: false, error: LINK_TAKEN_ERROR });
  assert.equal(links.get(ACCOUNT)?.email, FREELANCER);

  const again = await api("POST", "/api/session?mode=link", cookieHeader(createSessionCookie(FREELANCER)), { linkToken });
  assert.equal(again.status, 200);
  assert.equal(links.get(ACCOUNT)?.linkedAt, "2026-11-30T00:00:00.000Z", "the existing link is kept as it was");
});

test("a desktop session token may link, and gets no browser cookie for it", async () => {
  const api = sessionApi();
  const linkToken = createLinkToken({ accountId: OTHER_ACCOUNT, name: "Vic" }, { now: NOW }).token;
  const result = await api("POST", "/api/session?mode=link", { authorization: `Bearer ${createSessionToken(VIEWER).token}` }, { linkToken });
  assert.equal(result.status, 200);
  assert.equal((result.body as Answer).email, VIEWER);
  assert.equal(result.setCookie, undefined);
  assert.equal(links.get(OTHER_ACCOUNT)?.email, VIEWER);
});

// ---- DELETE /api/session?mode=link -------------------------------------------------------------

test("only an admin can remove a link, and the Launcher then asks to link again", async () => {
  const api = sessionApi(claims({ email: "edie.personal@elsewhere.test" }));
  links.set(ACCOUNT, { accountId: ACCOUNT, email: EDITOR, name: "Edie", linkedAt: "2026-11-30T00:00:00.000Z" });
  const url = `/api/session?mode=link&accountId=${ACCOUNT}`;

  assert.equal((await api("DELETE", url)).status, 401);
  for (const email of [EDITOR, VIEWER, FREELANCER]) {
    const refused = await api("DELETE", url, cookieHeader(createSessionCookie(email)));
    assert.equal(refused.status, 403, email);
    assert.match((refused.body as Answer).error, /admin/, email);
  }
  assert.equal((await api("DELETE", url, cookieHeader(createSessionCookie(STRANGER)))).status, 403);
  assert.equal(links.size, 1);

  const admin = cookieHeader(createSessionCookie(MAIN_ADMIN));
  assert.equal((await api("DELETE", "/api/session?mode=link&accountId=..%2F..%2Fescape", admin)).status, 400);
  assert.equal((await api("DELETE", "/api/session?mode=link", admin)).status, 400);

  const removed = await api("DELETE", url, admin);
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body, { ok: true, accountId: ACCOUNT, removed: true });
  assert.equal(removed.setCookie, undefined, "removing a link does not sign the admin out");
  assert.equal(links.size, 0);
  assert.deepEqual((await api("DELETE", url, admin)).body, { ok: true, accountId: ACCOUNT, removed: false });

  const after = await api("POST", "/api/session?mode=signon", {}, { ticket: TICKET });
  assert.equal((after.body as Answer).needsLink, true);
  assert.equal(after.setCookie, undefined);
});

test("a plain DELETE still only ends the session, and the other modes are unchanged", async () => {
  const api = sessionApi();
  const result = await api("DELETE", "/api/session");
  assert.equal(result.status, 200);
  assert.match(result.setCookie || "", /Max-Age=0/);
  assert.equal((await api("PUT", "/api/session?mode=signon", {}, { ticket: TICKET })).status, 405);
  // A cookie without an account id answers exactly what it always did.
  const plain = await api("GET", "/api/session", cookieHeader(createSessionCookie(VIEWER)));
  assert.deepEqual(plain.body, { ok: true, email: VIEWER, role: "viewer", accessChecked: true });
  assert.equal(guard.calls.length, 0, "no test above reached the network");
});
