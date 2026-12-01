import type { IncomingHttpHeaders } from "node:http";
import { createSessionToken } from "../../server/authSession.js";
import {
  authorizeTeamRequest,
  createTeamAccess,
  type TeamAccess,
  type TeamAuthorizer
} from "../../server/teamAccess.js";

/** Test-only signing secret. Sessions made here are worthless anywhere else. */
export const TEST_SESSION_SECRET = "test-only-session-secret";

export const MAIN_ADMIN = "stlprodz1101@gmail.com";
export const SECOND_ADMIN = "admin2@team.test";
export const EDITOR = "editor@team.test";
export const OTHER_EDITOR = "editor2@team.test";
export const FREELANCER = "freelancer@team.test";
export const VIEWER = "viewer@team.test";
export const STRANGER = "stranger@elsewhere.test";

/** The payload of the team settings document used across the server tests. */
export function teamSettingsPayload() {
  return {
    accessUsers: [
      { email: SECOND_ADMIN, role: "admin", label: "Second Admin" },
      { email: EDITOR, role: "editor", label: "Edie Editor" },
      { email: OTHER_EDITOR, role: "editor", label: "" },
      { email: FREELANCER, role: "freelancer", label: "Fran Freelancer" },
      { email: VIEWER, role: "viewer", label: "Vic Viewer" }
    ]
  };
}

export function useTestSessionSecret() {
  process.env.TAVERN_SESSION_SECRET = TEST_SESSION_SECRET;
}

/** Request headers for a signed-in user: a desktop session token, verified without any network. */
export function signedIn(email: string, accountId = ""): IncomingHttpHeaders {
  return { authorization: `Bearer ${createSessionToken(email, { accountId }).token}` };
}

export const ANONYMOUS: IncomingHttpHeaders = {};

/** A role resolver over a fixed settings payload, with no cache surprises between tests. */
export function fixedTeamAccess(payload: unknown = teamSettingsPayload()): TeamAccess {
  return createTeamAccess({ readSettings: async () => payload });
}

/** The real authorizer (session verification + role resolution) over a fixed team. */
export function fixedAuthorizer(payload: unknown = teamSettingsPayload()): TeamAuthorizer {
  const access = fixedTeamAccess(payload);
  return (headers, requirement) => authorizeTeamRequest(headers, requirement, access);
}

/**
 * Replaces `fetch` for the length of a test file. Every call is recorded, and any call the
 * handler does not answer fails the test, so nothing can reach the network by accident.
 */
export function installFetchGuard(handler?: (url: string, init: RequestInit | undefined) => Response | Promise<Response> | undefined) {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    calls.push(url);
    const answer = handler ? await handler(url, init) : undefined;
    if (answer) return answer;
    throw new Error(`Unexpected network call in a test: ${url}`);
  }) as typeof fetch;
  return {
    calls,
    restore() {
      globalThis.fetch = original;
    }
  };
}

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
