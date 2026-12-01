import type { IncomingMessage, ServerResponse } from "node:http";
import { applyCors } from "../server/cors.js";
import { readJsonBody, refuseUnsafeRequest, sendJson } from "../server/httpIo.js";
import { handleSyncRequest } from "../server/syncBackend.js";

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (applyCors(request, response)) return;
  // Calls that change something: a foreign `Origin` is 403, a body that is not JSON is 415.
  if (refuseUnsafeRequest(request, response)) return;

  let body: unknown = {};
  if (request.method === "POST") {
    try {
      body = await readJsonBody(request);
    } catch {
      sendJson(response, 400, { error: "Invalid JSON request body." });
      return;
    }
  }

  const result = await handleSyncRequest({
    method: request.method || "GET",
    url: request.url,
    headers: request.headers,
    body
  });
  sendJson(response, result.status, result.body);
}
