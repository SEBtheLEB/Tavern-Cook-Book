// The cross-site request rule (server/httpIo.ts) on its own, through each Vercel function in
// api/, and through the Express twins (server/app.ts) over a real loopback socket.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import assistantHandler from "../api/assistant.js";
import changesHandler from "../api/changes.js";
import liveblocksHandler from "../api/liveblocks-auth.js";
import sessionHandler from "../api/session.js";
import speechifyHandler from "../api/speechify.js";
import storyScribeHandler from "../api/story-scribe.js";
import syncHandler from "../api/sync.js";
import workshopSessionHandler from "../api/workshop-session.js";
import { createApp } from "../server/app.js";
import { FOREIGN_ORIGIN_ERROR, NOT_JSON_ERROR, unsafeRequestProblem } from "../server/httpIo.js";
import { installFetchGuard, MAIN_ADMIN, signedIn, useTestSessionSecret } from "./support/team.ts";

const PROJECT = "tales-of-the-tavern";
const OWN_HOST = "the-tavern-cook-book.vercel.app";
const none = {} as NodeJS.ProcessEnv;
const JSON_TYPE = { "content-type": "application/json" };
const FORM_TYPE = { "content-type": "application/x-www-form-urlencoded" };

let directory = "";
let guard: ReturnType<typeof installFetchGuard>;
let server: http.Server;
let port = 0;
const savedEnv: Record<string, string | undefined> = {};

before(async () => {
  useTestSessionSecret();
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "tavern-guard-test-"));
  for (const name of ["TAVERN_CHANGES_DIR", "TAVERN_ALLOWED_ORIGINS", "VERCEL"]) savedEnv[name] = process.env[name];
  process.env.TAVERN_CHANGES_DIR = directory;
  delete process.env.TAVERN_ALLOWED_ORIGINS;
  delete process.env.VERCEL;
  // Nothing here may reach the network: a call that gets past the rule is answered locally or fails.
  guard = installFetchGuard();
  server = createApp().listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  port = (server.address() as AddressInfo).port;
});
after(async () => {
  guard.restore();
  server.closeAllConnections?.();
  await new Promise((resolve) => server.close(resolve));
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await fs.rm(directory, { recursive: true, force: true });
});

// ---- The rule itself ---------------------------------------------------------------------------

const problem = (method: string, headers: Record<string, string>, env: NodeJS.ProcessEnv = none) => unsafeRequestProblem({ method, headers }, env);
const status = (method: string, headers: Record<string, string>, env: NodeJS.ProcessEnv = none) => problem(method, headers, env)?.status ?? 0;

test("reading is never refused, whatever the origin", () => {
  for (const method of ["GET", "HEAD", "OPTIONS", "get"]) {
    assert.equal(problem(method, { host: OWN_HOST, origin: "https://evil.example", "content-type": "text/plain", "content-length": "9" }), null, method);
  }
});

test("a call that changes something must come from this origin or an exactly allowed one", () => {
  for (const method of ["POST", "DELETE", "PUT", "PATCH", "post"]) {
    // No Origin: not a browser page (STL Workshop, the desktop app's own request, a script).
    assert.equal(status(method, { host: OWN_HOST }), 0, method);
    // The page's own origin, whatever host this deployment answers on.
    assert.equal(status(method, { host: OWN_HOST, origin: `https://${OWN_HOST}` }), 0, method);
    assert.equal(status(method, { host: "preview-abc.example.test", origin: "https://preview-abc.example.test" }), 0, method);
    assert.equal(status(method, { host: "Preview-ABC.example.test", origin: "https://preview-abc.example.test" }), 0, method);
    assert.equal(status(method, { host: "127.0.0.1:5174", origin: "http://127.0.0.1:5174" }), 0, method);
    // The exact CORS list: both production origins and loopback (the Vite dev page calls through a proxy).
    assert.equal(status(method, { host: OWN_HOST, origin: "https://stl-workshop.vercel.app" }), 0, method);
    assert.equal(status(method, { host: "127.0.0.1:5174", origin: "http://127.0.0.1:5173" }), 0, method);
    assert.equal(status(method, { host: "127.0.0.1:5174", origin: "http://localhost:5173" }), 0, method);

    for (const origin of [
      "https://evil.example",
      "null",
      "https://the-tavern-cook-book.vercel.app.evil.example",
      "https://stl-workshop-evil.vercel.app",
      "https://sub.the-tavern-cook-book.vercel.app",
      "http://127.0.0.2:5173",
      "file://",
      "chrome-extension://abcdefghijklmnop",
      "not an origin"
    ]) {
      const refused = problem(method, { host: OWN_HOST, origin, ...JSON_TYPE, "content-length": "2" });
      assert.deepEqual(refused, { status: 403, error: FOREIGN_ORIGIN_ERROR }, `${method} ${origin}`);
    }
    // Another site on the same host name but another port is another origin.
    assert.equal(status(method, { host: "preview-abc.example.test", origin: "https://preview-abc.example.test:8443" }), 403, method);
  }
  // An origin listed in TAVERN_ALLOWED_ORIGINS is allowed, exactly.
  const env = { TAVERN_ALLOWED_ORIGINS: "https://preview.example.test" } as NodeJS.ProcessEnv;
  assert.equal(status("POST", { host: OWN_HOST, origin: "https://preview.example.test" }, env), 0);
  assert.equal(status("POST", { host: OWN_HOST, origin: "https://preview.example.test.evil.example" }, env), 403);
});

test("on Vercel the forwarded host and protocol say which origin is this one", () => {
  const vercel = { VERCEL: "1" } as NodeJS.ProcessEnv;
  const forwarded = { host: "internal.invalid", "x-forwarded-host": "branch-preview.example.test", "x-forwarded-proto": "https" };
  assert.equal(status("POST", { ...forwarded, origin: "https://branch-preview.example.test" }, vercel), 0);
  assert.equal(status("POST", { ...forwarded, origin: "http://branch-preview.example.test" }, vercel), 403, "the plain-HTTP page of the same name is another origin");
  assert.equal(status("POST", { ...forwarded, origin: "https://evil.example" }, vercel), 403);
  // Anywhere else a forwarded host is only a header the caller wrote.
  assert.equal(status("POST", { ...forwarded, origin: "https://branch-preview.example.test" }, none), 403);
});

test("a body must be JSON; a call without a body needs no content type", () => {
  const own = { host: OWN_HOST, origin: `https://${OWN_HOST}` };
  // Bodiless calls that exist today: Google sign-in (only Authorization), sign-out, the Workshop session.
  assert.equal(status("POST", { ...own, authorization: "Bearer credential" }), 0);
  assert.equal(status("POST", { ...own, "content-length": "0" }), 0);
  assert.equal(status("DELETE", own), 0);
  assert.equal(status("POST", { host: OWN_HOST, authorization: "Bearer credential", ...JSON_TYPE, "content-length": "2" }), 0);

  for (const type of ["application/json", "application/json; charset=utf-8", "Application/JSON", "application/json;charset=UTF-8"]) {
    assert.equal(status("POST", { ...own, "content-type": type, "content-length": "17" }), 0, type);
    assert.equal(status("POST", { ...own, "content-type": type, "transfer-encoding": "chunked" }), 0, type);
  }
  // Everything an HTML form can send without asking, and anything else that is not JSON.
  for (const type of [
    "application/x-www-form-urlencoded",
    "application/x-www-form-urlencoded; charset=UTF-8",
    "multipart/form-data; boundary=----x",
    "text/plain",
    "text/plain;charset=UTF-8",
    "text/json",
    "application/jsonp",
    "application/octet-stream",
    "application/json-seq"
  ]) {
    assert.deepEqual(problem("POST", { ...own, "content-type": type, "content-length": "17" }), { status: 415, error: NOT_JSON_ERROR }, type);
    assert.equal(status("POST", { host: OWN_HOST, "content-type": type, "transfer-encoding": "chunked" }), 415, `${type}, no Origin`);
    assert.equal(status("DELETE", { ...own, "content-type": type, "content-length": "17" }), 415, type);
    // Naming a form type is refused even when no length is given.
    assert.equal(status("POST", { ...own, "content-type": type }), 415, type);
  }
  // A body with no content type at all.
  assert.equal(status("POST", { ...own, "content-length": "17" }), 415);
  assert.equal(status("POST", { ...own, "transfer-encoding": "chunked" }), 415);
  // The origin is checked first.
  assert.equal(status("POST", { host: OWN_HOST, origin: "https://evil.example", ...FORM_TYPE, "content-length": "17" }), 403);
});

// ---- The Vercel functions ----------------------------------------------------------------------

type Handler = (request: never, response: never) => unknown;
interface Sent { status: number; headers: Record<string, string>; text: string; json: any }

async function callFunction(handler: Handler, method: string, url: string, headers: Record<string, string>, body = ""): Promise<Sent> {
  const request = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), {
    method,
    url,
    headers: { host: OWN_HOST, ...(body ? { "content-length": String(Buffer.byteLength(body)) } : {}), ...headers },
    socket: { remoteAddress: "127.0.0.1" }
  });
  const sent = { status: 200, headers: {} as Record<string, string>, text: "" };
  const response = {
    get statusCode() { return sent.status; },
    set statusCode(value: number) { sent.status = value; },
    setHeader(name: string, value: string) { sent.headers[name.toLowerCase()] = String(value); },
    end(text?: string | Buffer) { sent.text = text ? text.toString() : ""; }
  };
  await handler(request as never, response as never);
  let json: any = null;
  try { json = JSON.parse(sent.text); } catch { json = null; }
  return { ...sent, json };
}

const bearer = () => ({ authorization: String(signedIn(MAIN_ADMIN).authorization) });
const blobHas = JSON.stringify({ action: "blob.has", project: PROJECT, sha256: [] });

test("every function that takes POST or DELETE applies the rule", async () => {
  const routes: Array<[string, Handler, string]> = [
    ["/api/assistant", assistantHandler as Handler, "POST"],
    ["/api/changes", changesHandler as Handler, "POST"],
    ["/api/liveblocks-auth", liveblocksHandler as Handler, "POST"],
    ["/api/session", sessionHandler as Handler, "POST"],
    ["/api/session", sessionHandler as Handler, "DELETE"],
    ["/api/speechify", speechifyHandler as Handler, "POST"],
    ["/api/story-scribe", storyScribeHandler as Handler, "POST"],
    ["/api/sync?scope=settings", syncHandler as Handler, "POST"],
    ["/api/workshop-session", workshopSessionHandler as Handler, "POST"]
  ];
  for (const [url, handler, method] of routes) {
    const foreign = await callFunction(handler, method, url, { ...bearer(), ...JSON_TYPE, origin: "https://evil.example" }, "{}");
    assert.equal(foreign.status, 403, `${method} ${url} from another site`);
    assert.deepEqual(foreign.json, { ok: false, error: FOREIGN_ORIGIN_ERROR });
    assert.equal(foreign.headers["set-cookie"], undefined, `${method} ${url}`);
    assert.equal(foreign.headers["access-control-allow-origin"], undefined, `${method} ${url}`);

    for (const type of ["application/x-www-form-urlencoded", "text/plain", "multipart/form-data; boundary=x"]) {
      const form = await callFunction(handler, method, url, { ...bearer(), "content-type": type }, "action=blob.has&project=tales-of-the-tavern");
      assert.equal(form.status, 415, `${method} ${url} as ${type}`);
      assert.deepEqual(form.json, { ok: false, error: NOT_JSON_ERROR });
      assert.equal(form.headers["set-cookie"], undefined, `${method} ${url}`);
    }

    // The same call as JSON from the page's own origin gets past the rule, whatever the route then answers.
    const own = await callFunction(handler, method, url, { ...JSON_TYPE, origin: `https://${OWN_HOST}` }, "{}");
    assert.equal(own.status === 403 && own.json?.error === FOREIGN_ORIGIN_ERROR, false, `${method} ${url} from its own page`);
    assert.notEqual(own.status, 415, `${method} ${url} from its own page`);
  }
  assert.deepEqual(guard.calls, [], "nothing that was refused, and nothing unsigned, reached another service");
});

test("the calls the apps make today still go through the functions", async () => {
  // Google sign-in from the page: POST /api/session with only Authorization, no body, same origin.
  // (A session token stands in for the Google credential; the route refuses it itself, with 401.)
  const signIn = await callFunction(sessionHandler as Handler, "POST", "/api/session", { ...bearer(), origin: `https://${OWN_HOST}` });
  assert.equal(signIn.status, 401);
  assert.match(signIn.json.error, /Sign in with Google/);

  // Sign-out from the page: DELETE with no body.
  const signOut = await callFunction(sessionHandler as Handler, "DELETE", "/api/session", { origin: `https://${OWN_HOST}` });
  assert.equal(signOut.status, 200);
  assert.match(signOut.headers["set-cookie"], /Max-Age=0|Expires=/i);
  // ...and from another site it changes nothing.
  const forcedSignOut = await callFunction(sessionHandler as Handler, "DELETE", "/api/session", { origin: "https://evil.example" });
  assert.equal(forcedSignOut.status, 403);
  assert.equal(forcedSignOut.headers["set-cookie"], undefined);

  // The desktop app's sign-on post: JSON from the window's session, no Origin.
  const signOn = await callFunction(sessionHandler as Handler, "POST", "/api/session?mode=signon", { ...JSON_TYPE, accept: "application/json" }, JSON.stringify({ ticket: "not-a-ticket" }));
  assert.notEqual(signOn.status, 403);
  assert.notEqual(signOn.status, 415);

  // STL Workshop: the session exchange with `{}` as JSON or with nothing, and the inbox with Bearer, JSON, no Origin.
  for (const body of ["{}", ""]) {
    const exchange = await callFunction(workshopSessionHandler as Handler, "POST", "/api/workshop-session", { ...bearer(), accept: "application/json", ...(body ? JSON_TYPE : {}) }, body);
    assert.equal(exchange.status, 401, "reached the route, which refuses a token that is not a Google credential");
  }
  const inbox = await callFunction(changesHandler as Handler, "POST", "/api/changes", { ...bearer(), ...JSON_TYPE }, blobHas);
  assert.equal(inbox.status, 200, inbox.text);
  assert.deepEqual(inbox.json, { ok: true, missing: [] });

  // A browser page on an allowed origin (the Cook Book inside STL Workshop's web build, the Vite dev page).
  for (const origin of ["https://stl-workshop.vercel.app", "http://127.0.0.1:5173", `https://${OWN_HOST}`]) {
    const fromPage = await callFunction(changesHandler as Handler, "POST", "/api/changes", { ...bearer(), ...JSON_TYPE, origin }, blobHas);
    assert.equal(fromPage.status, 200, `${origin}: ${fromPage.text}`);
    assert.equal(fromPage.headers["access-control-allow-origin"], origin);
  }
  // Vercel hands a function the body it already parsed; the headers still decide.
  const parsed = Object.assign(Readable.from([]), {
    method: "POST",
    url: "/api/changes",
    headers: { host: OWN_HOST, ...bearer(), ...FORM_TYPE, "content-length": "42" },
    body: { action: "blob.has", project: PROJECT, sha256: [] },
    socket: { remoteAddress: "127.0.0.1" }
  });
  let parsedStatus = 200;
  await changesHandler(parsed as never, { set statusCode(value: number) { parsedStatus = value; }, setHeader() {}, end() {} } as never);
  assert.equal(parsedStatus, 415);

  // Reading is untouched: a GET from anywhere is judged by its sign-in only.
  const read = await callFunction(changesHandler as Handler, "GET", "/api/changes?action=info", { ...bearer(), origin: "https://evil.example" });
  assert.equal(read.status, 200);
  assert.equal(read.headers["access-control-allow-origin"], undefined);
});

// ---- The Express twins -------------------------------------------------------------------------

function send(method: string, pathname: string, headers: Record<string, string> = {}, body = ""): Promise<Sent> {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, path: pathname, method, headers: { ...headers, ...(body ? { "content-length": String(Buffer.byteLength(body)) } : {}) } }, (response) => {
      let text = "";
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => {
        let json: any = null;
        try { json = JSON.parse(text); } catch { json = null; }
        const sentHeaders = Object.fromEntries(Object.entries(response.headers).map(([name, value]) => [name, String(value)]));
        resolve({ status: response.statusCode || 0, headers: sentHeaders, text, json });
      });
    });
    request.on("error", reject);
    request.end(body || undefined);
  });
}

test("the local backend applies the same rule to every route", async () => {
  const routes: Array<[string, string]> = [
    ["POST", "/api/assistant"],
    ["POST", "/api/changes"],
    ["POST", "/api/session"],
    ["DELETE", "/api/session"],
    ["POST", "/api/speechify"],
    ["POST", "/api/story-scribe"],
    ["POST", "/api/sync?scope=settings"],
    ["POST", "/api/workshop-session"]
  ];
  for (const [method, url] of routes) {
    const foreign = await send(method, url, { ...bearer(), ...JSON_TYPE, origin: "https://evil.example" }, "{}");
    assert.equal(foreign.status, 403, `${method} ${url} from another site`);
    assert.deepEqual(foreign.json, { ok: false, error: FOREIGN_ORIGIN_ERROR });
    assert.equal(foreign.headers["set-cookie"], undefined);

    for (const type of ["application/x-www-form-urlencoded", "text/plain"]) {
      const form = await send(method, url, { ...bearer(), "content-type": type }, type === "text/plain" ? blobHas : "action=blob.has&project=tales-of-the-tavern");
      assert.equal(form.status, 415, `${method} ${url} as ${type}`);
      assert.deepEqual(form.json, { ok: false, error: NOT_JSON_ERROR });
    }

    const own = await send(method, url, { ...JSON_TYPE, origin: `http://127.0.0.1:${port}` }, "{}");
    assert.equal(own.status === 403 && own.json?.error === FOREIGN_ORIGIN_ERROR, false, `${method} ${url} from its own page`);
    assert.notEqual(own.status, 415, `${method} ${url} from its own page`);
  }
  assert.deepEqual(guard.calls, []);
});

test("the calls the apps make today still go through the local backend", async () => {
  // Google sign-in: bodiless POST with only Authorization. Sign-out: bodiless DELETE.
  const signIn = await send("POST", "/api/session", { ...bearer(), origin: "http://127.0.0.1:5173" });
  assert.equal(signIn.status, 401);
  assert.match(signIn.json.error, /Sign in with Google/);
  const signOut = await send("DELETE", "/api/session", { origin: "http://127.0.0.1:5173" });
  assert.equal(signOut.status, 200);
  assert.match(signOut.headers["set-cookie"], /Max-Age=0|Expires=/i);

  // STL Workshop: session exchange (JSON `{}` or nothing, no Origin) and the inbox (Bearer, JSON, no Origin).
  for (const body of ["{}", ""]) {
    const exchange = await send("POST", "/api/workshop-session", { ...bearer(), accept: "application/json", ...(body ? JSON_TYPE : {}) }, body);
    assert.equal(exchange.status, 401);
  }
  const inbox = await send("POST", "/api/changes", { ...bearer(), ...JSON_TYPE }, blobHas);
  assert.equal(inbox.status, 200, inbox.text);
  assert.deepEqual(inbox.json, { ok: true, missing: [] });

  // The Vite dev page (another loopback port, through the proxy) and a page on this backend's own origin.
  for (const origin of ["http://127.0.0.1:5173", "http://localhost:5173", `http://127.0.0.1:${port}`]) {
    const fromPage = await send("POST", "/api/changes", { ...bearer(), "content-type": "application/json; charset=utf-8", origin }, blobHas);
    assert.equal(fromPage.status, 200, `${origin}: ${fromPage.text}`);
  }

  // Reading and preflights are as before.
  const read = await send("GET", "/api/changes?action=info", { ...bearer(), origin: "https://evil.example" });
  assert.equal(read.status, 200);
  assert.equal(read.headers["access-control-allow-origin"], undefined);
  const preflight = await send("OPTIONS", "/api/changes", { origin: "https://stl-workshop.vercel.app", "access-control-request-method": "POST" });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers["access-control-allow-origin"], "https://stl-workshop.vercel.app");
  assert.equal((await send("GET", "/api/health", { origin: "https://evil.example" })).status, 200);
});
