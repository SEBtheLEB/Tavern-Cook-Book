import type { IncomingMessage, ServerResponse } from "node:http";

/** Origins that may call the cross-origin endpoints (`/api/sync`, `/api/changes`). Exact matches only. */
export const BUILT_IN_ALLOWED_ORIGINS = [
  "https://stl-workshop.vercel.app",
  "https://the-tavern-cook-book.vercel.app"
];

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Returns the origin to echo in `Access-Control-Allow-Origin`, or "" when the origin is not
 * allowed. Allowed: the two production origins, loopback (`localhost`, `127.0.0.1`, any port)
 * and the exact origins listed in `TAVERN_ALLOWED_ORIGINS` (comma separated). There is no
 * wildcard or "looks like one of ours" rule: a preview deployment has to be listed.
 */
export function allowedCorsOrigin(origin: string, env: NodeJS.ProcessEnv = process.env): string {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return "";
  if (BUILT_IN_ALLOWED_ORIGINS.includes(normalized)) return normalized;
  if (LOOPBACK_HOSTS.has(new URL(normalized).hostname)) return normalized;
  return configuredOrigins(env).includes(normalized) ? normalized : "";
}

export function configuredOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  return String(env.TAVERN_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => normalizeOrigin(value))
    .filter(Boolean);
}

export function corsHeaders(origin: string, env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Authorization,Content-Type,If-None-Match",
    "Access-Control-Expose-Headers": "ETag",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };
  const allowed = allowedCorsOrigin(origin, env);
  if (allowed) headers["Access-Control-Allow-Origin"] = allowed;
  return headers;
}

/** Sets the CORS headers. Returns true when the request was a preflight and has been answered. */
export function applyCors(request: IncomingMessage, response: ServerResponse): boolean {
  const origin = String(request.headers.origin || "");
  Object.entries(corsHeaders(origin)).forEach(([name, value]) => response.setHeader(name, value));
  if (request.method !== "OPTIONS") return false;
  response.statusCode = 204;
  response.end();
  return true;
}

function normalizeOrigin(value: string): string {
  const text = String(value || "").trim();
  if (!text || text === "null") return "";
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    // An origin has no path, query, fragment or credentials. Anything else is not one.
    if (url.username || url.password || url.search || url.hash || (url.pathname && url.pathname !== "/")) return "";
    return url.origin;
  } catch {
    return "";
  }
}
