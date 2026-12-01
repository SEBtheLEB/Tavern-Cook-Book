import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";

const GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo";
const STL_WORKSHOP_GOOGLE_OAUTH_CLIENT_ID = "55508806253-p292f7oom6s1do0f9er1unfhi0mjjaen.apps.googleusercontent.com";
const SESSION_COOKIE_NAME = "tavern_cookbook_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

/** Prefix of a desktop session token: `tcs1.<payload>.<signature>`. */
export const SESSION_TOKEN_PREFIX = "tcs1";
export const SESSION_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export interface SessionPayload {
  email: string;
  expiresAt: number;
  /** Linked STL account id, when the session was created for one. */
  accountId?: string;
  /** Only desktop session tokens carry a kind. Browser cookies have none. */
  kind?: "desktop";
}

export type IdentitySource = "google" | "token" | "cookie";

export type VerifiedIdentity =
  | { ok: true; email: string; accountId?: string; via?: IdentitySource }
  | { ok: false; status: number; error: string };

export async function verifyRequestIdentity(headers: IncomingHttpHeaders): Promise<VerifiedIdentity> {
  const credential = bearerToken(headers);
  if (credential) {
    if (isSessionToken(credential)) {
      const session = readSessionToken(credential);
      if (!session) {
        return {
          ok: false,
          status: 401,
          error: "Your Cookbook session token is not valid or has expired. Sign in again."
        };
      }
      return { ok: true, email: session.email, accountId: session.accountId || "", via: "token" };
    }
    const google = await verifyGoogleIdToken(credential);
    return google.ok ? { ...google, via: "google" } : google;
  }

  const session = readSession(headers);
  if (session) return { ok: true, email: session.email, accountId: session.accountId || "", via: "cookie" };

  return {
    ok: false,
    status: 401,
    error: "Your secure Cookbook session has expired. Reconnect Google to continue."
  };
}

export async function verifyGoogleIdToken(credential: string): Promise<VerifiedIdentity> {
  if (!credential) {
    return { ok: false, status: 401, error: "Google did not return a sign-in credential." };
  }

  const response = await fetch(`${GOOGLE_TOKENINFO_URL}?id_token=${encodeURIComponent(credential)}`);
  if (!response.ok) {
    return { ok: false, status: 401, error: "Google sign-in could not be verified. Reconnect Google and try again." };
  }

  const payload = await response.json() as Record<string, unknown>;
  const email = normalizeEmail(String(payload.email || ""));
  const emailVerified = payload.email_verified === true || payload.email_verified === "true";
  if (!email || !emailVerified) {
    return { ok: false, status: 401, error: "Google account email is not verified." };
  }

  const expectedClientIds = googleOAuthClientIds();
  if (expectedClientIds.length && !expectedClientIds.includes(String(payload.aud || ""))) {
    return { ok: false, status: 401, error: "Google sign-in was issued for a different OAuth client." };
  }

  return { ok: true, email };
}

/**
 * The browser session cookie. `accountId` is the linked STL account when the session was
 * started by the STL Launcher's sign-on (or linked afterwards); it is optional, so cookies
 * issued before it existed keep working.
 */
export function createSessionCookie(email: string, options: { accountId?: string } = {}) {
  const secret = sessionSecret();
  if (!secret) throw new Error("TAVERN_SESSION_SECRET is not configured.");
  const payload: SessionPayload = {
    email: normalizeEmail(email),
    expiresAt: Date.now() + SESSION_MAX_AGE_SECONDS * 1000
  };
  const accountId = normalizeAccountId(options.accountId);
  if (accountId) payload.accountId = accountId;
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(encodedPayload, secret);
  return `${SESSION_COOKIE_NAME}=${encodedPayload}.${signature}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}${secureCookieSuffix()}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secureCookieSuffix()}`;
}

export function readSession(headers: IncomingHttpHeaders, now = Date.now()): SessionPayload | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const rawCookie = String(Array.isArray(headers.cookie) ? headers.cookie[0] || "" : headers.cookie || "");
  const cookie = rawCookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE_NAME}=`))
    ?.slice(SESSION_COOKIE_NAME.length + 1);
  if (!cookie) return null;

  const separator = cookie.lastIndexOf(".");
  if (separator <= 0) return null;
  const encodedPayload = cookie.slice(0, separator);
  const signature = cookie.slice(separator + 1);
  // The cookie signs the bare payload, exactly as it always has, so cookies issued before
  // desktop tokens existed still verify.
  if (!signatureMatches(signature, sign(encodedPayload, secret))) return null;
  return decodeSessionPayload(encodedPayload, now);
}

/**
 * A desktop session token for `Authorization: Bearer`. Same secret and payload as the cookie,
 * plus `kind: "desktop"` and an optional linked STL account id. The signature covers the
 * `tcs1.` prefix too, so a cookie value cannot be replayed as a token or the other way round.
 */
export function createSessionToken(
  email: string,
  options: { accountId?: string; now?: number; maxAgeSeconds?: number } = {}
): { token: string; expiresAt: string } {
  const secret = sessionSecret();
  if (!secret) throw new Error("TAVERN_SESSION_SECRET is not configured.");
  const now = options.now ?? Date.now();
  const expiresAt = now + (options.maxAgeSeconds ?? SESSION_TOKEN_MAX_AGE_SECONDS) * 1000;
  const payload: SessionPayload = {
    email: normalizeEmail(email),
    expiresAt,
    kind: "desktop"
  };
  const accountId = normalizeAccountId(options.accountId);
  if (accountId) payload.accountId = accountId;
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(`${SESSION_TOKEN_PREFIX}.${encodedPayload}`, secret);
  return {
    token: `${SESSION_TOKEN_PREFIX}.${encodedPayload}.${signature}`,
    expiresAt: new Date(expiresAt).toISOString()
  };
}

export function isSessionToken(value: string) {
  return value.startsWith(`${SESSION_TOKEN_PREFIX}.`);
}

export function readSessionToken(token: string, now = Date.now()): SessionPayload | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const parts = String(token || "").split(".");
  if (parts.length !== 3 || parts[0] !== SESSION_TOKEN_PREFIX) return null;
  const [, encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;
  if (!signatureMatches(signature, sign(`${SESSION_TOKEN_PREFIX}.${encodedPayload}`, secret))) return null;
  const payload = decodeSessionPayload(encodedPayload, now);
  if (!payload || payload.kind !== "desktop") return null;
  return payload;
}

/** Prefix of an account link token: `tcl1.<payload>.<signature>`. */
export const LINK_TOKEN_PREFIX = "tcl1";
export const LINK_TOKEN_MAX_AGE_SECONDS = 15 * 60;

export interface LinkTokenPayload {
  /** The STL account that asked to be linked. */
  accountId: string;
  /** Its display name, only for the sentence on the sign-in page. */
  name: string;
  expiresAt: number;
}

/**
 * A short-lived proof that an STL account signed in through the STL Launcher but is not linked
 * to a Cook Book team member yet. The desktop app keeps it in memory and sends it back with
 * `POST /api/session?mode=link` once the person has signed in with Google. It names no Cook
 * Book member and grants nothing on its own. Signed over the `tcl1.` prefix, so it can never
 * pass as a session cookie or a desktop session token.
 */
export function createLinkToken(
  input: { accountId: string; name?: string },
  options: { now?: number; maxAgeSeconds?: number } = {}
): { token: string; expiresAt: string } {
  const secret = sessionSecret();
  if (!secret) throw new Error("TAVERN_SESSION_SECRET is not configured.");
  const accountId = normalizeAccountId(input.accountId);
  if (!accountId) throw new Error("The STL account id is not valid.");
  const now = options.now ?? Date.now();
  const expiresAt = now + (options.maxAgeSeconds ?? LINK_TOKEN_MAX_AGE_SECONDS) * 1000;
  const payload = { kind: "link", sub: accountId, name: String(input.name || "").trim().slice(0, 200), expiresAt };
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = sign(`${LINK_TOKEN_PREFIX}.${encodedPayload}`, secret);
  return {
    token: `${LINK_TOKEN_PREFIX}.${encodedPayload}.${signature}`,
    expiresAt: new Date(expiresAt).toISOString()
  };
}

export function readLinkToken(token: string, now = Date.now()): LinkTokenPayload | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const parts = typeof token === "string" && token.length <= 2048 ? token.split(".") : [];
  if (parts.length !== 3 || parts[0] !== LINK_TOKEN_PREFIX) return null;
  const [, encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;
  if (!signatureMatches(signature, sign(`${LINK_TOKEN_PREFIX}.${encodedPayload}`, secret))) return null;
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Record<string, unknown>;
    if (payload.kind !== "link") return null;
    const accountId = normalizeAccountId(payload.sub);
    const expiresAt = Number(payload.expiresAt) || 0;
    if (!accountId || expiresAt <= now) return null;
    return { accountId, name: typeof payload.name === "string" ? payload.name.slice(0, 200) : "", expiresAt };
  } catch {
    return null;
  }
}

export function isSessionConfigured() {
  return Boolean(sessionSecret());
}

export function bearerToken(headers: IncomingHttpHeaders) {
  const raw = headers.authorization || headers.Authorization;
  const value = Array.isArray(raw) ? raw[0] : raw || "";
  return value.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
}

function decodeSessionPayload(encodedPayload: string, now: number): SessionPayload | null {
  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as Partial<SessionPayload>;
    const email = normalizeEmail(typeof payload.email === "string" ? payload.email : "");
    const expiresAt = Number(payload.expiresAt) || 0;
    if (!email || expiresAt <= now) return null;
    const session: SessionPayload = { email, expiresAt };
    const accountId = normalizeAccountId(payload.accountId);
    if (accountId) session.accountId = accountId;
    if (payload.kind === "desktop") session.kind = "desktop";
    return session;
  } catch {
    return null;
  }
}

function signatureMatches(received: string, expected: string) {
  const receivedBuffer = Buffer.from(received);
  const expectedBuffer = Buffer.from(expected);
  return receivedBuffer.length === expectedBuffer.length && timingSafeEqual(receivedBuffer, expectedBuffer);
}

function normalizeAccountId(value: unknown) {
  const text = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(text) ? text : "";
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function googleOAuthClientIds() {
  const values = [
    process.env.TAVERN_GOOGLE_OAUTH_CLIENT_ID
      || process.env.VITE_ACCESS_GOOGLE_OAUTH_CLIENT_ID
      || process.env.VITE_GOOGLE_OAUTH_CLIENT_ID
      || "",
    process.env.STL_WORKSHOP_GOOGLE_OAUTH_CLIENT_ID || STL_WORKSHOP_GOOGLE_OAUTH_CLIENT_ID
  ].flatMap((value) => value.split(",")).map((value) => value.trim()).filter(Boolean);
  return [...new Set(values)];
}

function sessionSecret() {
  const configured = String(process.env.TAVERN_SESSION_SECRET || "").trim();
  if (configured) return configured;
  // The development secret is public (it is in this file), so it never signs anything on a
  // deployment: not in production, and not on any Vercel environment (previews included).
  if (process.env.NODE_ENV === "production" || process.env.VERCEL) return "";
  return "local-tavern-session-development-only";
}

function secureCookieSuffix() {
  return process.env.NODE_ENV === "production" || process.env.VERCEL ? "; Secure" : "";
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}
