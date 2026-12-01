/**
 * STL Launcher single sign-on, backend half (docs/desktop-app.md).
 *
 * The STL Launcher starts the desktop app with a one-time sign-on ticket. The app posts it to
 * `POST /api/session?mode=signon`, and this module exchanges it, server to server, for the
 * claims of the STL account that is signed in to the Launcher. The ticket is never trusted on
 * its own and never logged; what the STL service answers is checked again here.
 */

export const STL_SIGNON_APP_ID = "tavern-cook-book";
export const DEFAULT_STL_SIGNON_EXCHANGE_URL = "https://stlproductionz.io/api/studio";
export const DEFAULT_STL_SIGNON_ISSUER = "https://stlproductionz.io";
export const STL_SIGNON_NOT_CONFIGURED_ERROR = "STL Launcher sign-on is not set up for the Cook Book yet.";
export const STL_SIGNON_REFUSED_ERROR = "The STL Launcher sign-on was not accepted. Open the Cook Book from STL Launcher again, or sign in with Google.";
export const STL_SIGNON_UNAVAILABLE_ERROR = "The STL sign-on service could not be reached. Sign in with Google instead.";

const EXCHANGE_TIMEOUT_MS = 8000;
const MAX_CLOCK_SKEW_MS = 5 * 60_000;
const TICKET_PATTERN = /^[A-Za-z0-9._~+/=-]{16,4096}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]+$/;

export interface StlSignOnClaims {
  issuer: string;
  /** The STL account id (`sub`), a lower-case UUID. */
  accountId: string;
  /** Lower-case, or "" when the STL account has none. */
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
  channel: string;
  /** Milliseconds since the epoch. */
  expiresAt: number;
  ticketId: string;
}

export type StlSignOnFailure =
  | "not-configured"
  | "ticket"
  | "refused"
  | "upstream"
  | "claims"
  | "audience"
  | "issuer"
  | "expired"
  | "subject";

export type StlSignOnExchange =
  | { ok: true; claims: StlSignOnClaims }
  | { ok: false; status: number; error: string; reason: StlSignOnFailure };

export interface StlSignOnConfig {
  configured: boolean;
  secret: string;
  exchangeUrl: string;
  issuer: string;
}

export interface StlSignOnOptions {
  fetch?: typeof fetch;
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  timeoutMs?: number;
}

export function isSignOnTicketShaped(value: unknown): value is string {
  return typeof value === "string" && TICKET_PATTERN.test(value);
}

/**
 * `TAVERN_STL_SIGNON_SECRET` turns sign-on on. The exchange address must be HTTPS (or loopback
 * HTTP for a local test service), so the secret can never be sent in the clear by a typo.
 */
export function stlSignOnConfig(env: NodeJS.ProcessEnv = process.env): StlSignOnConfig {
  const secret = String(env.TAVERN_STL_SIGNON_SECRET || "").trim();
  const exchangeUrl = safeExchangeUrl(String(env.TAVERN_STL_SIGNON_EXCHANGE_URL || "").trim() || DEFAULT_STL_SIGNON_EXCHANGE_URL);
  const issuer = normalizeIssuer(String(env.TAVERN_STL_SIGNON_ISSUER || "").trim() || DEFAULT_STL_SIGNON_ISSUER);
  return { configured: Boolean(secret && exchangeUrl && issuer), secret, exchangeUrl, issuer };
}

/** Exchanges a Launcher sign-on ticket for the STL account's claims. Never throws. */
export async function exchangeSignOnTicket(ticket: string, options: StlSignOnOptions = {}): Promise<StlSignOnExchange> {
  const config = stlSignOnConfig(options.env);
  if (!config.configured) return failure(503, STL_SIGNON_NOT_CONFIGURED_ERROR, "not-configured");
  if (!isSignOnTicketShaped(ticket)) return failure(400, "The sign-on ticket is missing or unreadable.", "ticket");

  const fetchImpl = options.fetch || fetch;
  const now = (options.now || Date.now)();
  let response: Response;
  try {
    response = await fetchImpl(config.exchangeUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.secret}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({ action: "app.signon.exchange", appId: STL_SIGNON_APP_ID, ticket }),
      redirect: "error",
      signal: AbortSignal.timeout(options.timeoutMs ?? EXCHANGE_TIMEOUT_MS)
    });
  } catch {
    return failure(502, STL_SIGNON_UNAVAILABLE_ERROR, "upstream");
  }

  let payload: unknown = null;
  try {
    payload = JSON.parse(await response.text());
  } catch {
    payload = null;
  }

  if (!response.ok) {
    // The service said no to this ticket (used, expired, for another app, or our secret is wrong).
    if ([400, 401, 403, 404, 409, 410, 422].includes(response.status)) return failure(401, STL_SIGNON_REFUSED_ERROR, "refused");
    return failure(502, STL_SIGNON_UNAVAILABLE_ERROR, "upstream");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return failure(502, STL_SIGNON_UNAVAILABLE_ERROR, "upstream");
  if ((payload as { ok?: unknown }).ok === false) return failure(401, STL_SIGNON_REFUSED_ERROR, "refused");

  return validateSignOnClaims(payload, { issuer: config.issuer, now });
}

/** Checks what the STL service answered. Claims may be at the top level or under `claims`. */
export function validateSignOnClaims(payload: unknown, expected: { issuer: string; now: number }): StlSignOnExchange {
  const outer = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : null;
  const nested = outer && outer.claims && typeof outer.claims === "object" && !Array.isArray(outer.claims)
    ? outer.claims as Record<string, unknown>
    : null;
  const claims = nested || outer;
  if (!claims) return failure(401, STL_SIGNON_REFUSED_ERROR, "claims");

  const audiences = (Array.isArray(claims.aud) ? claims.aud : [claims.aud]).map((value) => String(value ?? ""));
  if (!audiences.includes(STL_SIGNON_APP_ID)) {
    return failure(401, "This STL Launcher sign-on was made for a different application.", "audience");
  }

  const issuer = normalizeIssuer(typeof claims.iss === "string" ? claims.iss : "");
  if (!issuer || issuer !== normalizeIssuer(expected.issuer)) {
    return failure(401, "This STL Launcher sign-on came from an unexpected issuer.", "issuer");
  }

  const expiresAt = epochMilliseconds(claims.exp);
  if (!expiresAt || expiresAt <= expected.now) {
    return failure(401, "This STL Launcher sign-on has expired. Open the Cook Book from STL Launcher again.", "expired");
  }
  const issuedAt = epochMilliseconds(claims.iat);
  if (issuedAt && issuedAt > expected.now + MAX_CLOCK_SKEW_MS) {
    return failure(401, STL_SIGNON_REFUSED_ERROR, "claims");
  }

  const accountId = typeof claims.sub === "string" ? claims.sub.trim().toLowerCase() : "";
  if (!UUID_PATTERN.test(accountId)) {
    return failure(401, "This STL Launcher sign-on does not name an STL account.", "subject");
  }

  const rawEmail = typeof claims.email === "string" ? claims.email.trim().toLowerCase() : "";
  const email = rawEmail.length <= 254 && EMAIL_PATTERN.test(rawEmail) ? rawEmail : "";
  const verifiedFlag = claims.emailVerified ?? claims.email_verified;
  const picture = typeof claims.picture === "string" ? claims.picture.trim() : "";

  return {
    ok: true,
    claims: {
      issuer,
      accountId,
      email,
      emailVerified: Boolean(email) && verifiedFlag === true,
      name: typeof claims.name === "string" ? claims.name.trim().slice(0, 200) : "",
      picture: picture.length <= 2048 && /^https:\/\//i.test(picture) ? picture : "",
      channel: typeof claims.channel === "string" ? claims.channel.trim().slice(0, 40) : "",
      expiresAt,
      ticketId: typeof claims.jti === "string" ? claims.jti.trim().slice(0, 200) : ""
    }
  };
}

export interface SignOnRateLimiter {
  /** Counts one attempt for this caller. False when they are over the limit. */
  consume(key: string): boolean;
}

/** A light, in-memory limit per caller. It slows guessing; it is not the main defence. */
export function createSignOnRateLimiter(options: { limit?: number; windowMs?: number; now?: () => number; maxKeys?: number } = {}): SignOnRateLimiter {
  const limit = options.limit ?? 12;
  const windowMs = options.windowMs ?? 60_000;
  const maxKeys = options.maxKeys ?? 5000;
  const now = options.now ?? Date.now;
  const attempts = new Map<string, number[]>();
  return {
    consume(key: string) {
      const at = now();
      const caller = String(key || "unknown").slice(0, 100);
      if (attempts.size > maxKeys) {
        for (const [name, times] of attempts) {
          if (!times.some((time) => at - time < windowMs)) attempts.delete(name);
        }
        if (attempts.size > maxKeys) attempts.clear();
      }
      const recent = (attempts.get(caller) || []).filter((time) => at - time < windowMs);
      if (recent.length >= limit) {
        attempts.set(caller, recent);
        return false;
      }
      recent.push(at);
      attempts.set(caller, recent);
      return true;
    }
  };
}

function failure(status: number, error: string, reason: StlSignOnFailure): StlSignOnExchange {
  return { ok: false, status, error, reason };
}

/** `exp` and `iat` are seconds, as in a JWT. A value already in milliseconds is accepted as is. */
function epochMilliseconds(value: unknown) {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(number) || number <= 0) return 0;
  return number > 1e11 ? Math.floor(number) : Math.floor(number * 1000);
}

function normalizeIssuer(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback(url.hostname))) return "";
    if (url.username || url.password || url.search || url.hash) return "";
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

function safeExchangeUrl(value: string) {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash) return "";
    if (url.protocol === "https:") return url.toString();
    return url.protocol === "http:" && isLoopback(url.hostname) ? url.toString() : "";
  } catch {
    return "";
  }
}

function isLoopback(hostname: string) {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]";
}
