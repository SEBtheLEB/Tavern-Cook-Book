import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import handler from "../api/workshop-session.js";

function call(method: string, headers: Record<string, string> = {}) {
  const request = Object.assign(new EventEmitter(), { method, url: "/api/workshop-session", headers, socket: { remoteAddress: "127.0.0.1" } });
  const sent = { status: 0, headers: {} as Record<string, string>, body: "" };
  const response = {
    set statusCode(value: number) { sent.status = value; },
    setHeader(name: string, value: string) { sent.headers[name.toLowerCase()] = value; },
    end(text: string) { sent.body = text; }
  };
  return handler(request as never, response as never).then(() => ({ ...sent, json: JSON.parse(sent.body) }));
}

test("the Workshop session address only answers POST", async () => {
  const result = await call("GET");
  assert.equal(result.status, 405);
  assert.equal(result.headers.allow, "POST");
});

test("the Workshop session address refuses a call with no credential and never sets a cookie", async () => {
  const result = await call("POST");
  assert.equal(result.status, 401);
  assert.equal(result.json.ok, false);
  assert.equal(result.headers["set-cookie"], undefined);
  assert.equal(result.headers["cache-control"], "private, no-store");
});

test("a desktop token cannot be traded for another one there", async () => {
  const { createSessionToken } = await import("../server/authSession.js");
  const { token } = createSessionToken("stlprodz1101@gmail.com");
  const result = await call("POST", { authorization: `Bearer ${token}` });
  assert.notEqual(result.status, 200);
  assert.equal(result.json.token, undefined);
});
