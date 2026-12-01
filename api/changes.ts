import type { IncomingMessage, ServerResponse } from "node:http";
import { handleChangesApiRequest } from "../server/changesBackend.js";
import { applyCors } from "../server/cors.js";
import { BodyTooLargeError, readJsonBody, refuseUnsafeRequest, sendJson } from "../server/httpIo.js";

// A 3 MB file is about 4 MB as base64. The platform refuses request bodies over 4.5 MB, so
// this stays just under that and answers with a sentence instead of a platform error page.
const MAX_BODY_BYTES = 4_400_000;

/** `/api/changes`: game change requests for STL Workshop's Project Inbox. See docs/game-changes.md. */
export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (applyCors(request, response)) return;
  response.setHeader("Cache-Control", "private, no-store");
  // Calls that change something: a foreign `Origin` is 403, a body that is not JSON is 415.
  if (refuseUnsafeRequest(request, response)) return;

  let body: unknown = {};
  if (request.method === "POST") {
    try {
      body = await readJsonBody(request, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        sendJson(response, 413, { ok: false, error: "This request is too large. Files can be up to 3 MB." });
        return;
      }
      sendJson(response, 400, { ok: false, error: "Invalid JSON request body." });
      return;
    }
  }

  const result = await handleChangesApiRequest({
    method: request.method || "GET",
    url: request.url,
    headers: request.headers,
    body
  });

  if (result.raw) {
    // `action=blob`: the stored file itself, not JSON.
    response.statusCode = result.status;
    Object.entries(result.headers || {}).forEach(([name, value]) => response.setHeader(name, value));
    response.end(result.status === 304 ? undefined : result.raw);
    return;
  }
  sendJson(response, result.status, result.body, result.headers);
}
