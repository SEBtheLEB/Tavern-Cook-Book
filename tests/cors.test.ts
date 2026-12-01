import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedCorsOrigin, configuredOrigins, corsHeaders } from "../server/cors.js";

const none = {} as NodeJS.ProcessEnv;

test("the two production origins are allowed exactly", () => {
  assert.equal(allowedCorsOrigin("https://stl-workshop.vercel.app", none), "https://stl-workshop.vercel.app");
  assert.equal(allowedCorsOrigin("https://the-tavern-cook-book.vercel.app", none), "https://the-tavern-cook-book.vercel.app");
});

test("loopback is allowed on any port", () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:5181", "http://localhost", "https://localhost:8443", "http://127.0.0.1:1"]) {
    assert.equal(allowedCorsOrigin(origin, none), origin);
  }
});

test("look-alike Vercel hosts are refused: there is no substring rule", () => {
  for (const origin of [
    "https://stl-workshop-evil.vercel.app",
    "https://evil-stl-workshop.vercel.app",
    "https://the-tavern-cook-book-git-main-someone.vercel.app",
    "https://the-tavern-cook-book.vercel.app.evil.example",
    "https://stl-workshop.vercel.app.evil.example",
    "http://stl-workshop.vercel.app",
    "https://stl-workshop.vercel.app:8443",
    "https://sub.stl-workshop.vercel.app"
  ]) {
    assert.equal(allowedCorsOrigin(origin, none), "", origin);
  }
});

test("other origins and things that are not origins are refused", () => {
  for (const origin of [
    "",
    "null",
    "https://evil.example",
    "http://localhost.evil.example",
    "http://127.0.0.1.evil.example",
    "http://127.0.0.2:5173",
    "http://[::1]:5173",
    "file:///C:/index.html",
    "chrome-extension://abcdef",
    "https://stl-workshop.vercel.app/some/path",
    "https://user:pw@stl-workshop.vercel.app",
    "not a url"
  ]) {
    assert.equal(allowedCorsOrigin(origin, none), "", origin);
  }
});

test("TAVERN_ALLOWED_ORIGINS adds exact origins", () => {
  const env = { TAVERN_ALLOWED_ORIGINS: " https://cook-book-preview.vercel.app , https://studio.example/ ,, not-an-origin, https://x.example/path " } as NodeJS.ProcessEnv;
  assert.deepEqual(configuredOrigins(env), ["https://cook-book-preview.vercel.app", "https://studio.example"]);
  assert.equal(allowedCorsOrigin("https://cook-book-preview.vercel.app", env), "https://cook-book-preview.vercel.app");
  assert.equal(allowedCorsOrigin("https://studio.example", env), "https://studio.example");
  assert.equal(allowedCorsOrigin("https://cook-book-preview-2.vercel.app", env), "");
  assert.equal(allowedCorsOrigin("https://studio.example.evil.example", env), "");
  assert.equal(allowedCorsOrigin("http://studio.example", env), "");
  // The built-in origins and loopback still work alongside the list.
  assert.equal(allowedCorsOrigin("https://stl-workshop.vercel.app", env), "https://stl-workshop.vercel.app");
});

test("the allow header is only sent for an allowed origin", () => {
  const allowed = corsHeaders("https://stl-workshop.vercel.app", none);
  assert.equal(allowed["Access-Control-Allow-Origin"], "https://stl-workshop.vercel.app");
  assert.equal(allowed["Access-Control-Allow-Methods"], "GET,POST,OPTIONS");
  assert.equal(allowed.Vary, "Origin");

  const refused = corsHeaders("https://stl-workshop-evil.vercel.app", none);
  assert.equal("Access-Control-Allow-Origin" in refused, false);
  assert.equal("Access-Control-Allow-Credentials" in allowed, false, "cross-origin callers use a Bearer token, not the cookie");
});
