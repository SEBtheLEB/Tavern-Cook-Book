import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handleSpeechifyPost, listSpeechifyVoices, synthesizeSpeechifyAudio } from "../server/speechifyBackend.js";
import { NOT_A_MEMBER_ERROR } from "../server/teamAccess.js";
import {
  ANONYMOUS,
  EDITOR,
  fixedAuthorizer,
  installFetchGuard,
  jsonResponse,
  signedIn,
  STRANGER,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

// Narration is for the Cook Book team. Any network call the handler below does not answer fails
// the test, so nothing can reach Speechify (or Google) by accident.
let guard: ReturnType<typeof installFetchGuard>;
const savedKey = process.env.SPEECHIFY_API_KEY;
const authorize = fixedAuthorizer();
const narration = { text: "Once upon a time in the tavern.", voiceId: "john-rhys-davies", language: "en-US" };

before(() => {
  useTestSessionSecret();
  guard = installFetchGuard((url) => {
    // Google's check for a signed-in account that is not a team member: a perfectly valid Google account.
    if (url.startsWith("https://oauth2.googleapis.com/tokeninfo")) {
      return jsonResponse(200, { email: STRANGER, email_verified: "true", aud: "55508806253-p292f7oom6s1do0f9er1unfhi0mjjaen.apps.googleusercontent.com" });
    }
    if (url.startsWith("https://api.speechify.ai/v1/voices")) return jsonResponse(200, { voices: [{ id: "john-rhys-davies", name: "John", locale: "en-GB" }] });
    return undefined;
  });
});
after(() => {
  guard.restore();
  if (savedKey === undefined) delete process.env.SPEECHIFY_API_KEY; else process.env.SPEECHIFY_API_KEY = savedKey;
});
beforeEach(() => {
  process.env.SPEECHIFY_API_KEY = "test-fixture-not-a-key";
  guard.calls.length = 0;
});

const errorOf = (result: { body: Buffer | Uint8Array }) => (JSON.parse(Buffer.from(result.body).toString("utf8")) as { error?: string }).error || "";
const speechifyCalls = () => guard.calls.filter((url) => url.includes("speechify"));

test("narration is refused for anyone who is not signed in, before Speechify is called", async () => {
  for (const action of [undefined, "recording-status", "load-recording", "record"]) {
    const result = await handleSpeechifyPost(ANONYMOUS, { ...narration, texts: [narration.text], action }, authorize);
    assert.equal(result.status, 401, String(action));
  }
  assert.equal((await synthesizeSpeechifyAudio({ authorization: "Bearer tcs1.forged.forged" }, narration, authorize)).status, 401);
  assert.equal((await listSpeechifyVoices(ANONYMOUS, authorize)).status, 401);
  assert.deepEqual(speechifyCalls(), []);
});

test("a verified Google account that is not on the team cannot use narration", async () => {
  // Both ways a stranger can be signed in: a session, and a real Google credential.
  for (const headers of [signedIn(STRANGER), { authorization: "Bearer a-valid-google-credential-for-a-stranger" }]) {
    const synthesis = await handleSpeechifyPost(headers, narration, authorize);
    assert.equal(synthesis.status, 403);
    assert.equal(synthesis.contentType, "application/json");
    assert.equal(errorOf(synthesis), NOT_A_MEMBER_ERROR);

    for (const action of ["recording-status", "load-recording", "record"]) {
      const result = await handleSpeechifyPost(headers, { ...narration, texts: [narration.text], action }, authorize);
      assert.equal(result.status, 403, action);
      assert.equal(errorOf(result), NOT_A_MEMBER_ERROR, action);
    }
    const voices = await listSpeechifyVoices(headers, authorize);
    assert.equal(voices.status, 403);
    assert.deepEqual(voices.body, { error: NOT_A_MEMBER_ERROR });
  }
  assert.deepEqual(speechifyCalls(), [], "the studio's Speechify budget was not touched");
});

test("a team member of any role gets past the gate", async () => {
  // With no key configured the next answer is "not connected": the request got past the access check
  // and still spent nothing.
  delete process.env.SPEECHIFY_API_KEY;
  for (const email of [VIEWER, EDITOR]) {
    const result = await handleSpeechifyPost(signedIn(email), narration, authorize);
    assert.equal(result.status, 503, email);
    assert.match(errorOf(result), /Speechify is not connected/, email);
  }
  assert.deepEqual(speechifyCalls(), []);

  // With a key, a member's request is checked as before (here: no text) and the voice list is fetched.
  process.env.SPEECHIFY_API_KEY = "test-fixture-not-a-key";
  const empty = await handleSpeechifyPost(signedIn(VIEWER), { voiceId: "john-rhys-davies" }, authorize);
  assert.equal(empty.status, 400);
  const voices = await listSpeechifyVoices(signedIn(VIEWER), authorize);
  assert.equal(voices.status, 200);
  assert.equal(speechifyCalls().length, 1);
});

test("shared recordings are still made by an admin only", async () => {
  const result = await handleSpeechifyPost(signedIn(EDITOR), { ...narration, action: "record" }, authorize);
  assert.equal(result.status, 403);
  assert.match(errorOf(result), /admin/);
  assert.deepEqual(speechifyCalls(), []);
});

test("the team list being unreadable is a 503, not an open door", async () => {
  const unreadable = fixedAuthorizerThatCannotRead();
  const result = await handleSpeechifyPost(signedIn(EDITOR), narration, unreadable);
  assert.equal(result.status, 503);
  assert.deepEqual(speechifyCalls(), []);
});

function fixedAuthorizerThatCannotRead() {
  return async () => ({ ok: false as const, status: 503, error: "Team access could not be checked right now. Try again in a moment." });
}
