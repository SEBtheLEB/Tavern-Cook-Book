import "dotenv/config";
import express from "express";
import { getAssistantHealth } from "./assistantBackend.js";
import { handleChangesApiRequest } from "./changesBackend.js";
import { corsHeaders } from "./cors.js";
import { handleDriveListRequest } from "./driveListBackend.js";
import { handleGuardedAssistantRequest, handleGuardedStoryScribeRequest } from "./scribeAccess.js";
import { handleSessionRequest } from "./sessionBackend.js";
import { getSyncHealth, handleSyncRequest } from "./syncBackend.js";
import { getStoryScribeHealth } from "./storyScribeBackend.js";
import { getSpeechifyHealth, handleSpeechifyPost, listSpeechifyVoices } from "./speechifyBackend.js";

const app = express();
const port = Number(process.env.PORT || 5174);

app.use(express.json({ limit: "25mb" }));

// The same exact-origin CORS rule the Vercel functions use for the cross-origin endpoints.
app.use(["/api/sync", "/api/changes"], (request, response, next) => {
  Object.entries(corsHeaders(String(request.headers.origin || ""))).forEach(([name, value]) => response.setHeader(name, value));
  if (request.method === "OPTIONS") {
    response.status(204).end();
    return;
  }
  next();
});

app.all("/api/session", async (request, response) => {
  const result = await handleSessionRequest({
    method: request.method,
    url: request.originalUrl,
    headers: request.headers,
    body: request.method === "POST" ? request.body || {} : {},
    remoteAddress: request.socket.remoteAddress || ""
  });
  if (result.setCookie) response.setHeader("Set-Cookie", result.setCookie);
  response.setHeader("Cache-Control", "private, no-store");
  response.status(result.status).json(result.body);
});

// The desktop token exchange under an address with no query string (see api/workshop-session.ts).
app.post("/api/workshop-session", async (request, response) => {
  const result = await handleSessionRequest({
    method: "POST",
    url: "/api/session?mode=desktop",
    headers: request.headers,
    body: {},
    remoteAddress: request.socket.remoteAddress || ""
  });
  response.setHeader("Cache-Control", "private, no-store");
  response.status(result.status).json(result.body);
});

app.get("/api/health", (_request, response) => {
  response.json(getAssistantHealth());
});

app.post("/api/assistant", async (request, response) => {
  const result = await handleGuardedAssistantRequest(request.headers, request.body || {});
  response.status(result.status).json(result.body);
});

app.get("/api/story-scribe", (_request, response) => {
  response.json(getStoryScribeHealth());
});

app.post("/api/story-scribe", async (request, response) => {
  const result = await handleGuardedStoryScribeRequest(request.headers, request.body || {});
  response.status(result.status).json(result.body);
});

app.get("/api/speechify", async (request, response) => {
  if (request.query.mode === "health") {
    response.json(getSpeechifyHealth());
    return;
  }
  const result = await listSpeechifyVoices(request.headers);
  response.status(result.status).json(result.body);
});

app.post("/api/speechify", async (request, response) => {
  const result = await handleSpeechifyPost(request.headers, request.body || {});
  response.status(result.status).type(result.contentType).send(result.body);
});

app.get("/api/sync", async (request, response) => {
  const result = await handleSyncRequest({
    method: "GET",
    url: request.originalUrl,
    headers: request.headers,
    body: {}
  });
  response.status(result.status).json(result.body);
});

app.post("/api/sync", async (request, response) => {
  const result = await handleSyncRequest({
    method: "POST",
    url: request.originalUrl,
    headers: request.headers,
    body: request.body || {}
  });
  response.status(result.status).json(result.body);
});

app.get("/api/sync-health", (_request, response) => {
  response.json(getSyncHealth());
});

app.all("/api/changes", async (request, response) => {
  const result = await handleChangesApiRequest({
    method: request.method,
    url: request.originalUrl,
    headers: request.headers,
    body: request.method === "POST" ? request.body || {} : {}
  });
  if (result.raw) {
    // `action=blob`: the stored file itself, not JSON.
    response.status(result.status).set(result.headers || {});
    response.end(result.status === 304 ? undefined : result.raw);
    return;
  }
  response.setHeader("Cache-Control", "private, no-store");
  response.status(result.status).json(result.body);
});

app.get("/api/drive-list", async (request, response) => {
  const result = await handleDriveListRequest({
    method: "GET",
    url: request.originalUrl,
    headers: request.headers
  });
  response.status(result.status).json(result.body);
});

app.listen(port, "127.0.0.1", () => {
  console.log(`The Tavern Cook Book backend is running on http://127.0.0.1:${port}`);
});
