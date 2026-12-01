import type { IncomingHttpHeaders } from "node:http";
import {
  bearerToken,
  clearSessionCookie,
  createLinkToken,
  createSessionCookie,
  createSessionToken,
  isSessionConfigured,
  isSessionToken,
  readLinkToken,
  readSession,
  readSessionToken,
  verifyGoogleIdToken,
  verifyRequestIdentity,
  type VerifiedIdentity
} from "./authSession.js";
import {
  ChangeStoreUnavailableError,
  findAccountLink,
  isValidAccountId,
  removeAccountLink,
  saveAccountLink,
  type ChangeStore
} from "./changeRequests.js";
import { defaultChangeStore } from "./changesBackend.js";
import {
  createSignOnRateLimiter,
  exchangeSignOnTicket,
  isSignOnTicketShaped,
  type StlSignOnExchange
} from "./stlSignOn.js";
import {
  ACCESS_UNCHECKED_ERROR,
  NOT_A_MEMBER_ERROR,
  resolveTeamRole,
  roleIsAdmin,
  type TeamAccessResolution
} from "./teamAccess.js";

export interface SessionRequest {
  method: string;
  url?: string;
  headers: IncomingHttpHeaders;
  /** The JSON body of a `POST` (`mode=signon`, `mode=link`). */
  body?: unknown;
  /** The caller's address, for the light sign-on rate limit. */
  remoteAddress?: string;
}

export interface SessionResult {
  status: number;
  body: unknown;
  /** A `Set-Cookie` value, when the answer sets or clears the browser session. */
  setCookie?: string;
}

export interface SessionDeps {
  verifyGoogle: (credential: string) => Promise<VerifiedIdentity>;
  resolveRole: (email: string) => Promise<TeamAccessResolution>;
  /** Who is calling: the session cookie, a desktop session token or a Google credential. */
  verifyIdentity?: (headers: IncomingHttpHeaders) => Promise<VerifiedIdentity>;
  /** Exchanges an STL Launcher sign-on ticket for the STL account's claims (server/stlSignOn.ts). */
  exchangeTicket?: (ticket: string) => Promise<StlSignOnExchange>;
  /** Where account links are kept: the game changes store. `null` when there is none. */
  linkStore?: () => ChangeStore | null;
  /** False when this caller has tried sign-on or linking too often. */
  allowSignOn?: (caller: string) => boolean;
  now?: () => number;
}

export const SIGNON_STORE_ERROR = "STL Launcher sign-on is not set up for the Cook Book yet.";
export const SIGNON_RATE_ERROR = "Too many sign-on attempts. Wait a minute and try again.";
export const LINK_TOKEN_ERROR = "This link request has expired. Open the Cook Book from STL Launcher again.";
export const LINK_TAKEN_ERROR = "This STL account is already linked to another Cook Book member. Ask a Cook Book admin to remove that link first.";
export const LINKED_MEMBER_GONE_ERROR = "The Cook Book member linked to this STL account is no longer on the team. Ask Sebastien to add you, or ask an admin to remove the link.";

const defaultRateLimiter = createSignOnRateLimiter();

const defaultDeps: Required<SessionDeps> = {
  verifyGoogle: verifyGoogleIdToken,
  resolveRole: resolveTeamRole,
  verifyIdentity: verifyRequestIdentity,
  exchangeTicket: (ticket) => exchangeSignOnTicket(ticket),
  linkStore: defaultChangeStore,
  allowSignOn: (caller) => defaultRateLimiter.consume(caller),
  now: Date.now
};

/**
 * `/api/session`.
 *
 * - `GET`: who the browser cookie (or a desktop `Bearer tcs1…` token) belongs to, and their role.
 * - `POST` with a Google credential: starts the browser session (cookie).
 * - `POST ?mode=desktop` with a Google credential: answers a desktop session token and sets no cookie.
 * - `POST ?mode=signon` `{ticket}`: STL Launcher single sign-on. Starts the browser session for the
 *   team member linked to the STL account, links a verified team email on first use, or answers
 *   `needsLink` with a link token.
 * - `POST ?mode=link` `{linkToken}`: links that STL account to the signed-in team member.
 * - `DELETE ?mode=link&accountId=…`: an admin removes a link.
 * - `DELETE`: ends the browser session.
 *
 * `role` is the server's answer (`null` = not on the team). `accessChecked` is false only when
 * the team list could not be read, so the caller knows `role: null` is not a refusal.
 */
export async function handleSessionRequest(request: SessionRequest, overrides: Partial<SessionDeps> = {}): Promise<SessionResult> {
  const deps: Required<SessionDeps> = { ...defaultDeps, ...overrides };
  const mode = sessionParam(request.url, "mode");

  if (request.method === "DELETE") {
    if (mode === "link") return removeLink(request, deps);
    return { status: 200, body: { ok: true }, setCookie: clearSessionCookie() };
  }

  if (!isSessionConfigured()) {
    return { status: 503, body: { ok: false, error: "Secure Cookbook sessions are not configured." } };
  }

  if (request.method === "GET") {
    const bearer = bearerToken(request.headers);
    if (bearer && isSessionToken(bearer)) {
      const tokenSession = readSessionToken(bearer);
      if (!tokenSession) {
        return { status: 401, body: { ok: false, error: "Your Cookbook session token is not valid or has expired. Sign in again." } };
      }
      const access = await deps.resolveRole(tokenSession.email);
      return {
        status: 200,
        body: {
          ok: true,
          email: tokenSession.email,
          role: access.role,
          accessChecked: access.checked,
          accountId: tokenSession.accountId || "",
          expiresAt: new Date(tokenSession.expiresAt).toISOString()
        }
      };
    }

    const session = readSession(request.headers);
    if (!session) {
      return { status: 401, body: { ok: false, error: "Secure Cookbook session is unavailable." } };
    }
    const access = await deps.resolveRole(session.email);
    return {
      status: 200,
      body: {
        ok: true,
        email: session.email,
        role: access.role,
        accessChecked: access.checked,
        ...(session.accountId ? { accountId: session.accountId } : {})
      },
      // The refreshed cookie keeps the linked STL account.
      setCookie: createSessionCookie(session.email, { accountId: session.accountId })
    };
  }

  if (request.method !== "POST") {
    return { status: 405, body: { ok: false, error: "Method not allowed." } };
  }

  if (mode === "signon") return signOnWithLauncherTicket(request, deps);
  if (mode === "link") return linkAccount(request, deps);

  const credential = bearerToken(request.headers);
  if (isSessionToken(credential)) {
    return { status: 401, body: { ok: false, error: "Sign in with Google to start a Cookbook session." } };
  }
  const identity = await deps.verifyGoogle(credential);
  if (!identity.ok) {
    return { status: identity.status, body: { ok: false, error: identity.error } };
  }
  const access = await deps.resolveRole(identity.email);

  if (mode === "desktop") {
    // A desktop token is only handed to someone who is on the team right now. Every later
    // call still resolves the role again, so removing a member stops their token working.
    if (!access.role) {
      return access.checked
        ? { status: 403, body: { ok: false, error: NOT_A_MEMBER_ERROR } }
        : { status: 503, body: { ok: false, error: ACCESS_UNCHECKED_ERROR } };
    }
    const { token, expiresAt } = createSessionToken(identity.email);
    return {
      status: 200,
      body: { ok: true, email: identity.email, role: access.role, token, expiresAt }
    };
  }

  return {
    status: 200,
    body: { ok: true, email: identity.email, role: access.role, accessChecked: access.checked },
    setCookie: createSessionCookie(identity.email)
  };
}

/**
 * `POST ?mode=signon` `{ticket}`. The ticket is exchanged with the STL service, never trusted
 * as sent, and the answer only ever names a Cook Book member who is on the team right now.
 */
async function signOnWithLauncherTicket(request: SessionRequest, deps: Required<SessionDeps>): Promise<SessionResult> {
  if (!deps.allowSignOn(callerKey(request))) return refuse(429, SIGNON_RATE_ERROR);

  const ticket = bodyString(request.body, "ticket");
  if (!isSignOnTicketShaped(ticket)) return refuse(400, "The sign-on ticket is missing or unreadable.");

  const exchange = await deps.exchangeTicket(ticket);
  if (!exchange.ok) return refuse(exchange.status, exchange.error);
  const claims = exchange.claims;

  return withLinkStore(deps, async (store) => {
    const link = await findAccountLink(store, claims.accountId);
    if (link) {
      const access = await deps.resolveRole(link.email);
      if (!access.role) return access.checked ? refuse(403, LINKED_MEMBER_GONE_ERROR) : refuse(503, ACCESS_UNCHECKED_ERROR);
      return signedOn(link.email, access, claims.accountId, link.name || claims.name);
    }

    // First time: an STL account whose own verified email is a team member is linked at once.
    if (claims.emailVerified && claims.email) {
      const access = await deps.resolveRole(claims.email);
      if (access.role) {
        await saveAccountLink(store, { accountId: claims.accountId, email: claims.email, name: claims.name }, new Date(deps.now()));
        return signedOn(claims.email, access, claims.accountId, claims.name);
      }
      if (!access.checked) return refuse(503, ACCESS_UNCHECKED_ERROR);
    }

    // Anyone else signs in with Google once; the link token ties that sign-in to this STL account.
    const { token, expiresAt } = createLinkToken({ accountId: claims.accountId, name: claims.name }, { now: deps.now() });
    return {
      status: 200,
      body: {
        ok: false,
        needsLink: true,
        account: { name: claims.name },
        linkToken: token,
        linkTokenExpiresAt: expiresAt
      }
    };
  });
}

/** `POST ?mode=link` `{linkToken}`, signed in as a team member: links the STL account to them. */
async function linkAccount(request: SessionRequest, deps: Required<SessionDeps>): Promise<SessionResult> {
  if (!deps.allowSignOn(callerKey(request))) return refuse(429, SIGNON_RATE_ERROR);

  const pending = readLinkToken(bodyString(request.body, "linkToken"), deps.now());
  if (!pending) return refuse(401, LINK_TOKEN_ERROR);

  const identity = await deps.verifyIdentity(request.headers);
  if (!identity.ok) return refuse(identity.status, identity.error);
  const access = await deps.resolveRole(identity.email);
  if (!access.role) return access.checked ? refuse(403, NOT_A_MEMBER_ERROR) : refuse(503, ACCESS_UNCHECKED_ERROR);

  return withLinkStore(deps, async (store) => {
    const existing = await findAccountLink(store, pending.accountId);
    if (existing && existing.email !== identity.email) return refuse(409, LINK_TAKEN_ERROR);
    if (!existing) {
      await saveAccountLink(store, { accountId: pending.accountId, email: identity.email, name: pending.name }, new Date(deps.now()));
    }
    const result = signedOn(identity.email, access, pending.accountId, pending.name);
    // A desktop session token is not a browser session; only cookie and Google callers get the cookie.
    if (identity.via === "token") delete result.setCookie;
    return result;
  });
}

/** `DELETE ?mode=link&accountId=…`, admin only. The Launcher then no longer signs that account in. */
async function removeLink(request: SessionRequest, deps: Required<SessionDeps>): Promise<SessionResult> {
  if (!isSessionConfigured()) return refuse(503, "Secure Cookbook sessions are not configured.");
  const identity = await deps.verifyIdentity(request.headers);
  if (!identity.ok) return refuse(identity.status, identity.error);
  const access = await deps.resolveRole(identity.email);
  if (!access.role) return access.checked ? refuse(403, NOT_A_MEMBER_ERROR) : refuse(503, ACCESS_UNCHECKED_ERROR);
  if (!roleIsAdmin(access.role)) return refuse(403, "Only a Cook Book admin can do this.");

  const accountId = sessionParam(request.url, "accountId").trim();
  if (!isValidAccountId(accountId)) return refuse(400, "The STL account id is not valid.");

  return withLinkStore(deps, async (store) => {
    const removed = await removeAccountLink(store, accountId);
    return { status: 200, body: { ok: true, accountId, removed } };
  });
}

function signedOn(email: string, access: TeamAccessResolution, accountId: string, fallbackName: string): SessionResult {
  return {
    status: 200,
    body: {
      ok: true,
      email,
      role: access.role,
      accessChecked: access.checked,
      name: access.label.trim() || fallbackName || email,
      accountId,
      linked: true
    },
    setCookie: createSessionCookie(email, { accountId })
  };
}

async function withLinkStore(
  deps: Required<SessionDeps>,
  run: (store: ChangeStore) => Promise<SessionResult>
): Promise<SessionResult> {
  let store: ChangeStore | null;
  try {
    store = deps.linkStore();
  } catch {
    store = null;
  }
  if (!store) return refuse(503, SIGNON_STORE_ERROR);
  try {
    return await run(store);
  } catch (error) {
    if (error instanceof ChangeStoreUnavailableError) return refuse(503, SIGNON_STORE_ERROR);
    return refuse(503, "The Cook Book could not read its account links right now. Try again in a moment.");
  }
}

function refuse(status: number, error: string): SessionResult {
  return { status, body: { ok: false, error } };
}

function bodyString(body: unknown, field: string) {
  const value = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>)[field] : undefined;
  return typeof value === "string" ? value.trim() : "";
}

/** The platform's forwarded address when there is one, else the socket's. */
function callerKey(request: SessionRequest) {
  const forwarded = request.headers["x-forwarded-for"];
  const first = String(Array.isArray(forwarded) ? forwarded[0] || "" : forwarded || "").split(",")[0].trim();
  return first || String(request.remoteAddress || "").trim() || "unknown";
}

function sessionParam(url: string | undefined, name: string) {
  try {
    return new URL(url || "/api/session", "http://localhost").searchParams.get(name) || "";
  } catch {
    return "";
  }
}
