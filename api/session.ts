import type { IncomingMessage, ServerResponse } from "node:http";
import { BodyTooLargeError, readJsonBody } from "../server/httpIo.js";
import { handleSessionRequest } from "../server/sessionBackend.js";

// A sign-on ticket or a link token, nothing more.
const MAX_BODY_BYTES = 16_384;

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  response.setHeader("Content-Type", "application/json");
  response.setHeader("Cache-Control", "private, no-store");

  let body: unknown = {};
  if (request.method === "POST") {
    try {
      body = await readJsonBody(request, MAX_BODY_BYTES);
    } catch (error) {
      if (error instanceof BodyTooLargeError) {
        response.statusCode = 413;
        response.end(JSON.stringify({ ok: false, error: "The request is too large." }));
        return;
      }
      // A Google sign-in sends no body at all; an unreadable one is treated the same way.
      body = {};
    }
  }

  const result = await handleSessionRequest({
    method: request.method || "GET",
    url: request.url,
    headers: request.headers,
    body,
    remoteAddress: request.socket?.remoteAddress || ""
  });
  if (result.setCookie) response.setHeader("Set-Cookie", result.setCookie);
  response.statusCode = result.status;
  response.end(JSON.stringify(result.body));
}
