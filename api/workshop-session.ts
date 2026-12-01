import type { IncomingMessage, ServerResponse } from "node:http";
import { handleSessionRequest } from "../server/sessionBackend.js";

/**
 * `POST /api/workshop-session` with a Google credential as `Authorization: Bearer`: answers a
 * desktop session token (`{ok, email, role, token, expiresAt}`) and sets no cookie.
 *
 * It is `POST /api/session?mode=desktop` under an address with no query string, because STL
 * Workshop's Project Inbox only accepts an exact address for the place it sends a credential to
 * (`signIn.session` in the game project's `editor.changeSources`).
 */
export default async function handler(request: IncomingMessage, response: ServerResponse) {
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Cache-Control", "private, no-store");
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.setHeader("Allow", "POST");
    response.end(JSON.stringify({ ok: false, error: "Method not allowed." }));
    return;
  }
  const result = await handleSessionRequest({
    method: "POST",
    url: "/api/session?mode=desktop",
    headers: request.headers,
    body: {},
    remoteAddress: request.socket?.remoteAddress || ""
  });
  response.statusCode = result.status;
  response.end(JSON.stringify(result.body));
}
