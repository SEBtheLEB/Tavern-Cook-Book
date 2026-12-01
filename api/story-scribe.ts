import type { IncomingMessage, ServerResponse } from "node:http";
import { readJsonBody, refuseUnsafeRequest, sendJson } from "../server/httpIo.js";
import { handleGuardedStoryScribeRequest } from "../server/scribeAccess.js";
import { getStoryScribeHealth } from "../server/storyScribeBackend.js";

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (request.method === "GET") {
    sendJson(response, 200, getStoryScribeHealth());
    return;
  }

  if (request.method !== "POST") {
    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }
  // Calls that change something: a foreign `Origin` is 403, a body that is not JSON is 415.
  if (refuseUnsafeRequest(request, response)) return;

  let body: unknown;
  try {
    body = await readJsonBody(request);
  } catch {
    sendJson(response, 400, { error: "Invalid JSON request body." });
    return;
  }

  // Signed-in team members who may edit only; checked before anything reaches OpenAI.
  const result = await handleGuardedStoryScribeRequest(request.headers, body);
  sendJson(response, result.status, result.body);
}
