import type { IncomingHttpHeaders } from "node:http";
import { Liveblocks } from "@liveblocks/node";
import { authorizeTeamRequest, type TeamAuthorizer, type TeamRole } from "./teamAccess.js";

interface LiveblocksAuthRequest {
  method: string;
  headers: IncomingHttpHeaders;
  body?: unknown;
}

interface LiveblocksAuthResult {
  status: number;
  body: unknown;
}

interface RequestedUser {
  name?: string;
  email?: string;
  picture?: string;
}

export type LiveblocksRoomAccess = "read" | "full";

export interface LiveblocksSessionGrant {
  email: string;
  room: string;
  access: LiveblocksRoomAccess;
  userInfo: { name: string; email: string; picture: string; role: TeamRole };
}

export interface LiveblocksAuthDeps {
  authorize: TeamAuthorizer;
  /** Asks Liveblocks for the room token. Injected so tests never reach the network. */
  issueToken: (grant: LiveblocksSessionGrant) => Promise<{ status: number; body: string }>;
}

const DEFAULT_ROOM = "tavern-cook-book:live-v1";

const defaultDeps: LiveblocksAuthDeps = {
  authorize: authorizeTeamRequest,
  issueToken: async (grant) => {
    const liveblocks = new Liveblocks({ secret: liveblocksSecret() });
    const session = liveblocks.prepareSession(grant.email, { userInfo: grant.userInfo });
    session.allow(grant.room, grant.access === "read" ? session.READ_ACCESS : session.FULL_ACCESS);
    return session.authorize();
  }
};

export function getLiveblocksHealth() {
  return {
    ok: Boolean(liveblocksSecret()),
    configured: Boolean(liveblocksSecret()),
    room: liveblocksRoomId()
  };
}

/** Viewers may watch the shared room; anyone who may edit the Cook Book may write to it. */
export function liveblocksAccessForRole(role: TeamRole): LiveblocksRoomAccess {
  return role === "viewer" ? "read" : "full";
}

export async function handleLiveblocksAuthRequest(
  request: LiveblocksAuthRequest,
  deps: LiveblocksAuthDeps = defaultDeps
): Promise<LiveblocksAuthResult> {
  if (request.method === "GET") {
    return json(200, getLiveblocksHealth());
  }

  if (request.method !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  // The role is resolved on the server from the team settings. Whatever role the request
  // body claims is ignored.
  const auth = await deps.authorize(request.headers, "member");
  if (!auth.ok) {
    return json(auth.status, { error: auth.error });
  }

  if (!liveblocksSecret()) {
    return json(503, {
      error: "Realtime collaboration is not configured. Set LIVEBLOCKS_SECRET_KEY in Vercel.",
      configured: false
    });
  }

  const body = request.body && typeof request.body === "object" ? request.body as Record<string, unknown> : {};
  const room = normalizeRoom(String(body.room || liveblocksRoomId()));
  const requestedUser = normalizeRequestedUser(body.user);

  if (requestedUser.email && requestedUser.email.toLowerCase() !== auth.email) {
    return json(403, { error: "Realtime user email does not match the signed-in Google account." });
  }

  const result = await deps.issueToken({
    email: auth.email,
    room,
    access: liveblocksAccessForRole(auth.role),
    userInfo: {
      name: requestedUser.name || auth.email,
      email: auth.email,
      picture: requestedUser.picture || "",
      role: auth.role
    }
  });
  return json(result.status, JSON.parse(result.body));
}

function normalizeRoom(room: string) {
  const trimmed = room.trim();
  if (!trimmed || trimmed === "undefined") return liveblocksRoomId();
  if (trimmed !== liveblocksRoomId()) return liveblocksRoomId();
  return trimmed;
}

function normalizeRequestedUser(value: unknown): RequestedUser {
  if (!value || typeof value !== "object") return {};
  const raw = value as Record<string, unknown>;
  return {
    name: typeof raw.name === "string" ? raw.name : "",
    email: typeof raw.email === "string" ? raw.email : "",
    picture: typeof raw.picture === "string" ? raw.picture : ""
  };
}

function liveblocksSecret() {
  return (process.env.LIVEBLOCKS_SECRET_KEY || "").trim();
}

function liveblocksRoomId() {
  return (process.env.LIVEBLOCKS_ROOM_ID || process.env.VITE_TAVERN_REALTIME_ROOM_ID || DEFAULT_ROOM).trim();
}

function json(status: number, body: unknown): LiveblocksAuthResult {
  return { status, body };
}
