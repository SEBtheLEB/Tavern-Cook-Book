import type { IncomingMessage, ServerResponse } from "node:http";

/** Thrown by `readJsonBody` when the request body is larger than the caller allows. */
export class BodyTooLargeError extends Error {
  constructor() {
    super("The request is too large.");
    this.name = "BodyTooLargeError";
  }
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
