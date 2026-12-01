import type { IncomingHttpHeaders } from "node:http";
import { handleAssistantRequest } from "./assistantBackend.js";
import { handleStoryScribeRequest } from "./storyScribeBackend.js";
import { authorizeTeamRequest, type TeamAuthorizer } from "./teamAccess.js";

interface ScribeResult {
  status: number;
  body: unknown;
}

/**
 * The Tavern Scribe and Story Scribe spend the studio's OpenAI budget and write Cook Book
 * content, so both are for signed-in team members who may edit. The check happens here,
 * before the request body is looked at and before anything is sent to OpenAI.
 */
export async function handleGuardedAssistantRequest(
  headers: IncomingHttpHeaders,
  body: unknown,
  authorize: TeamAuthorizer = authorizeTeamRequest
): Promise<ScribeResult> {
  const access = await authorize(headers, "edit");
  if (!access.ok) return { status: access.status, body: { error: access.error } };
  return handleAssistantRequest((body || {}) as Parameters<typeof handleAssistantRequest>[0]);
}

export async function handleGuardedStoryScribeRequest(
  headers: IncomingHttpHeaders,
  body: unknown,
  authorize: TeamAuthorizer = authorizeTeamRequest
): Promise<ScribeResult> {
  const access = await authorize(headers, "edit");
  if (!access.ok) return { status: access.status, body: { error: access.error } };
  return handleStoryScribeRequest((body || {}) as Parameters<typeof handleStoryScribeRequest>[0]);
}
