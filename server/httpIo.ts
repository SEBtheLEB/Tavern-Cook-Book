import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from "node:http";
import { allowedCorsOrigin } from "./cors.js";

/** Thrown by `readJsonBody` when the request body is larger than the caller allows. */
export class BodyTooLargeError extends Error {
  constructor() {
    super("The request is too large.");
    this.name = "BodyTooLargeError";
  }
}

export const FOREIGN_ORIGIN_ERROR = "This request came from a page that may not call the Cook Book.";
export const NOT_JSON_ERROR = "Send the request body as JSON (Content-Type: application/json).";

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * The cross-site request rule for every call that changes something (`POST`, `DELETE`, anything
 * that is not `GET`, `HEAD` or `OPTIONS`). `null` when the call may go on, otherwise the answer.
 *
 * 1. A browser names the page a call comes from in `Origin`. When it is there it must be this
 *    backend's own origin or one of the exact origins `server/cors.ts` allows; anything else is
 *    403. A caller that sends no `Origin` (STL Workshop, the desktop app's own request, a
 *    script) is not a browser page and is judged by its sign-in alone.
 * 2. A body must be `application/json`. The types a plain HTML form can send
 *    (`application/x-www-form-urlencoded`, `multipart/form-data`, `text/plain`) are refused with
 *    415, so a form on another site cannot reach a route even where the browser sends cookies.
 *    A call with no body and no `Content-Type` (Google sign-in on `POST /api/session`, `DELETE`)
 *    is fine.
 */
export function unsafeRequestProblem(
  request: { method?: string; headers: IncomingHttpHeaders },
  env: NodeJS.ProcessEnv = process.env
): { status: 403 | 415; error: string } | null {
  const method = String(request.method || "GET").toUpperCase();
  if (READ_ONLY_METHODS.has(method)) return null;

  const origin = headerValue(request.headers.origin);
  if (origin && !isOwnOrigin(origin, request.headers, env) && !allowedCorsOrigin(origin, env)) {
    return { status: 403, error: FOREIGN_ORIGIN_ERROR };
  }

  const contentType = headerValue(request.headers["content-type"]).split(";")[0].trim().toLowerCase();
  if ((contentType || hasBody(request.headers)) && contentType !== "application/json") {
    return { status: 415, error: NOT_JSON_ERROR };
  }
  return null;
}

/** Answers a call `unsafeRequestProblem` refuses. True when it did, and the handler should stop. */
export function refuseUnsafeRequest(request: IncomingMessage, response: ServerResponse): boolean {
  const problem = unsafeRequestProblem(request);
  if (!problem) return false;
  sendJson(response, problem.status, { ok: false, error: problem.error }, { "Cache-Control": "private, no-store" });
  return true;
}

function hasBody(headers: IncomingHttpHeaders): boolean {
  if (headerValue(headers["transfer-encoding"])) return true;
  const length = headerValue(headers["content-length"]);
  // Anything that is not plainly "0" counts as a body, including a length that cannot be read.
  return Boolean(length) && !/^0+$/.test(length);
}

/** Is `origin` the address this request was sent to? */
function isOwnOrigin(origin: string, headers: IncomingHttpHeaders, env: NodeJS.ProcessEnv): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const hosts = [headerValue(headers.host)];
  if (env.VERCEL) {
    // On Vercel the platform sets these itself; a caller cannot choose them.
    hosts.push(headerValue(headers["x-forwarded-host"]));
    const forwardedProtocol = headerValue(headers["x-forwarded-proto"]).split(",")[0].trim().toLowerCase();
    if (forwardedProtocol && `${forwardedProtocol}:` !== url.protocol) return false;
  }
  return hosts.some((host) => Boolean(host) && host.toLowerCase() === url.host.toLowerCase());
}

function headerValue(value: string | string[] | undefined): string {
  return String(Array.isArray(value) ? value[0] || "" : value || "").trim();
}

/**
 * The JSON body of a request. Uses the body the platform already parsed when there is one,
 * otherwise reads the stream, stopping as soon as it passes `maxBytes`.
 */
export async function readJsonBody(request: IncomingMessage, maxBytes = Number.POSITIVE_INFINITY): Promise<unknown> {
  const requestWithBody = request as IncomingMessage & { body?: unknown };
  if (requestWithBody.body && typeof requestWithBody.body === "object" && !Buffer.isBuffer(requestWithBody.body)) {
    return requestWithBody.body;
  }

  const declared = Number(request.headers["content-length"] || 0);
  if (declared > maxBytes) throw new BodyTooLargeError();

  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) throw new BodyTooLargeError();
    chunks.push(buffer);
  }

  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export function sendJson(response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}) {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  Object.entries(headers).forEach(([name, value]) => response.setHeader(name, value));
  response.end(JSON.stringify(body));
}
