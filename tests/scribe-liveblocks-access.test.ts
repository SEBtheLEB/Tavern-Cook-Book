import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  handleLiveblocksAuthRequest,
  liveblocksAccessForRole,
  type LiveblocksSessionGrant
} from "../server/liveblocksAuthBackend.js";
import { handleGuardedAssistantRequest, handleGuardedStoryScribeRequest } from "../server/scribeAccess.js";
import { NOT_A_MEMBER_ERROR } from "../server/teamAccess.js";
import {
  ANONYMOUS,
  EDITOR,
  fixedAuthorizer,
  FREELANCER,
  installFetchGuard,
  MAIN_ADMIN,
  signedIn,
  STRANGER,
  useTestSessionSecret,
  VIEWER
} from "./support/team.ts";

// Any network call fails these tests: nothing below may reach OpenAI or Liveblocks.
let guard: ReturnType<typeof installFetchGuard>;
const savedOpenAiKey = process.env.OPENAI_API_KEY;
const savedLiveblocksKey = process.env.LIVEBLOCKS_SECRET_KEY;

before(() => {
  useTestSessionSecret();
  process.env.OPENAI_API_KEY = "test-fixture-not-a-key";
  process.env.LIVEBLOCKS_SECRET_KEY = "sk_test_fixture";
  guard = installFetchGuard();
});
after(() => {
  guard.restore();
  if (savedOpenAiKey === undefined) delete process.env.OPENAI_API_KEY; else process.env.OPENAI_API_KEY = savedOpenAiKey;
  if (savedLiveblocksKey === undefined) delete process.env.LIVEBLOCKS_SECRET_KEY; else process.env.LIVEBLOCKS_SECRET_KEY = savedLiveblocksKey;
});

const authorize = fixedAuthorizer();
const scribeBody = { command: "Write the whole game for me", database: { entries: [] }, mode: "patch" };
const storyBody = { command: "Rewrite this chapter", scope: "currentPage", chapter: { id: "c1", title: "One", pages: [] } };

for (const [name, run, realBody] of [
  ["/api/assistant", handleGuardedAssistantRequest, scribeBody],
  ["/api/story-scribe", handleGuardedStoryScribeRequest, storyBody]
] as const) {
  test(`${name} refuses anyone who is not a signed-in editor, before OpenAI is called`, async () => {
    const anonymous = await run(ANONYMOUS, realBody, authorize);
    assert.equal(anonymous.status, 401);

    const stranger = await run(signedIn(STRANGER), realBody, authorize);
    assert.equal(stranger.status, 403);
    assert.equal((stranger.body as { error: string }).error, NOT_A_MEMBER_ERROR);

    const viewer = await run(signedIn(VIEWER), realBody, authorize);
    assert.equal(viewer.status, 403);
    assert.match((viewer.body as { error: string }).error, /view only/);

    const badToken = await run({ authorization: "Bearer tcs1.forged.forged" }, realBody, authorize);
    assert.equal(badToken.status, 401);

    assert.deepEqual(guard.calls, [], "no request left the server");
  });

  test(`${name} lets freelancers, editors and admins through to the Scribe`, async () => {
    for (const email of [FREELANCER, EDITOR, MAIN_ADMIN]) {
      // An empty body gets past the access check and is then refused by the Scribe itself,
      // which shows the request reached it without spending anything.
      const result = await run(signedIn(email), {}, authorize);
      assert.equal(result.status, 400, email);
      assert.match((result.body as { error: string }).error, /Missing .*command/);
    }
    assert.deepEqual(guard.calls, []);
  });
}

function liveblocks(headers: Record<string, unknown>, body: unknown) {
  const grants: LiveblocksSessionGrant[] = [];
  return handleLiveblocksAuthRequest(
    { method: "POST", headers: headers as never, body },
    { authorize, issueToken: async (grant) => { grants.push(grant); return { status: 200, body: JSON.stringify({ token: "room-token" }) }; } }
  ).then((result) => ({ result, grants }));
}

test("Liveblocks access follows the role", () => {
  assert.equal(liveblocksAccessForRole("viewer"), "read");
  assert.equal(liveblocksAccessForRole("freelancer"), "full");
  assert.equal(liveblocksAccessForRole("editor"), "full");
  assert.equal(liveblocksAccessForRole("admin"), "full");
});

test("Liveblocks ignores the role in the request and uses the server's", async () => {
  const claimsAdmin = { room: "tavern-cook-book:live-v1", user: { name: "Vic", email: VIEWER, picture: "", role: "admin" } };
  const viewer = await liveblocks(signedIn(VIEWER), claimsAdmin);
  assert.equal(viewer.result.status, 200);
  assert.equal(viewer.grants.length, 1);
  assert.equal(viewer.grants[0].access, "read");
  assert.deepEqual(viewer.grants[0].userInfo, { name: "Vic", email: VIEWER, picture: "", role: "viewer" });

  // The other way round too: a request that asks for less still gets the member's real role.
  const editor = await liveblocks(signedIn(EDITOR), { user: { email: EDITOR, role: "viewer" } });
  assert.equal(editor.grants[0].access, "full");
  assert.equal(editor.grants[0].userInfo.role, "editor");

  const noRole = await liveblocks(signedIn(FREELANCER), { user: { email: FREELANCER } });
  assert.equal(noRole.grants[0].access, "full");
  assert.equal(noRole.grants[0].userInfo.role, "freelancer");
});

test("Liveblocks refuses non-members, anonymous callers and a borrowed email", async () => {
  const stranger = await liveblocks(signedIn(STRANGER), { user: { email: STRANGER, role: "admin" } });
  assert.equal(stranger.result.status, 403);
  assert.equal((stranger.result.body as { error: string }).error, NOT_A_MEMBER_ERROR);
  assert.equal(stranger.grants.length, 0);

  const anonymous = await liveblocks({}, { user: { email: MAIN_ADMIN, role: "admin" } });
  assert.equal(anonymous.result.status, 401);
  assert.equal(anonymous.grants.length, 0);

  const borrowed = await liveblocks(signedIn(VIEWER), { user: { email: MAIN_ADMIN, role: "admin" } });
  assert.equal(borrowed.result.status, 403);
  assert.equal(borrowed.grants.length, 0);
});

test("Liveblocks only ever grants the configured room", async () => {
  const { grants } = await liveblocks(signedIn(EDITOR), { room: "some-other-room", user: { email: EDITOR } });
  assert.equal(grants[0].room, "tavern-cook-book:live-v1");
  assert.deepEqual(guard.calls, []);
});
