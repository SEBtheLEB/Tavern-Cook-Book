import type { IncomingHttpHeaders } from "node:http";
import { verifyRequestIdentity, type VerifiedIdentity } from "./authSession.js";
import { readSyncJson, syncProvider } from "./syncStore.js";

/**
 * Server-side team roles. The browser keeps its own copy of the list for display, but every
 * backend route decides access from here: the team settings document, read through the
 * backend's own storage credentials.
 */
export type TeamRole = "admin" | "editor" | "freelancer" | "viewer";

export interface TeamAccessUser {
  email: string;
  role: TeamRole;
  label: string;
}

/** `member` = any role, `edit` = freelancer, editor or admin, `admin` = admin only. */
export type TeamAccessRequirement = "member" | "edit" | "admin";

export interface TeamAccessResolution {
  /** `null` when the email is not on the team. */
  role: TeamRole | null;
  /** The label saved next to the email in Settings, or "". */
  label: string;
  /** False when the team settings could not be read and only the built-in list was used. */
  checked: boolean;
}

export interface TeamAccess {
  resolve(email: string): Promise<TeamAccessResolution>;
  invalidate(): void;
}

export interface TeamAccessOptions {
  /** Returns the settings document's payload, or null when there is none. Throws when it cannot be read. */
  readSettings: () => Promise<unknown>;
  ttlMs?: number;
  staleMs?: number;
  /** The shortest time between two re-reads made because an email was not on the cached list. */
  missRefreshMs?: number;
  now?: () => number;
}

export type TeamAuthorization =
  | { ok: true; email: string; role: TeamRole; name: string; accountId: string }
  | { ok: false; status: number; error: string };

export type TeamAuthorizer = (
  headers: IncomingHttpHeaders,
  requirement: TeamAccessRequirement
) => Promise<TeamAuthorization>;

// Keep these two in step with src/utils/accessControl.ts (tests/team-access.test.ts checks it).
export const MAIN_ADMIN_EMAIL = "stlprodz1101@gmail.com";
export const DEFAULT_ACCESS_USERS: TeamAccessUser[] = [
  { email: "stlprodz1101@gmail.com", role: "admin", label: "Sebastien / Main Admin" },
  { email: "sebastianac1101@gmail.com", role: "freelancer", label: "Sebastien backup" }
];

export const NOT_A_MEMBER_ERROR = "This Google account is not on the Cook Book team. Ask Sebastien to add you.";
export const ACCESS_UNCHECKED_ERROR = "Team access could not be checked right now. Try again in a moment.";

const ROLE_ORDER: Record<TeamRole, number> = { viewer: 0, freelancer: 1, editor: 2, admin: 3 };
const DEFAULT_TTL_MS = 30_000;
const DEFAULT_STALE_MS = 10 * 60_000;
const DEFAULT_MISS_REFRESH_MS = 5_000;

export function normalizeTeamRole(value: unknown, fallback: TeamRole = "viewer"): TeamRole {
  if (value === "admin" || value === "editor" || value === "freelancer" || value === "viewer") return value;
  return fallback;
}

export function roleCanEdit(role: TeamRole | null | undefined) {
  return Boolean(role) && ROLE_ORDER[role as TeamRole] >= ROLE_ORDER.freelancer;
}

export function roleIsAdmin(role: TeamRole | null | undefined) {
  return role === "admin";
}

export function roleMeets(role: TeamRole | null | undefined, requirement: TeamAccessRequirement) {
  if (!role) return false;
  if (requirement === "admin") return roleIsAdmin(role);
  if (requirement === "edit") return roleCanEdit(role);
  return true;
}

/**
 * The team list the browser would end up with for this settings payload: the built-in users,
 * overridden by `payload.accessUsers`, with the main admin always an admin.
 */
export function teamAccessUsersFromSettings(settingsPayload: unknown): TeamAccessUser[] {
  const source = settingsPayload && typeof settingsPayload === "object"
    ? (settingsPayload as { accessUsers?: unknown }).accessUsers
    : undefined;
  const byEmail = new Map<string, TeamAccessUser>();
  DEFAULT_ACCESS_USERS.forEach((user) => byEmail.set(user.email, { ...user }));

  if (Array.isArray(source)) {
    source.forEach((value) => {
      if (!value || typeof value !== "object") return;
      const candidate = value as { email?: unknown; role?: unknown; label?: unknown };
      const email = normalizeEmail(candidate.email);
      if (!email || !email.includes("@")) return;
      byEmail.set(email, {
        email,
        role: normalizeTeamRole(candidate.role),
        label: typeof candidate.label === "string" ? candidate.label : ""
      });
    });
  }

  byEmail.set(MAIN_ADMIN_EMAIL, {
    email: MAIN_ADMIN_EMAIL,
    role: "admin",
    label: byEmail.get(MAIN_ADMIN_EMAIL)?.label || "Sebastien / Main Admin"
  });
  return [...byEmail.values()];
}

export function findTeamUser(email: string, settingsPayload: unknown): TeamAccessUser | null {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  return teamAccessUsersFromSettings(settingsPayload).find((user) => user.email === normalized) || null;
}

export function resolveRoleFromSettings(email: string, settingsPayload: unknown): TeamRole | null {
  return findTeamUser(email, settingsPayload)?.role || null;
}

interface TeamListRead {
  payload: unknown;
  checked: boolean;
  fromCache: boolean;
}

/** A role resolver with a short cache over an injected settings reader. */
export function createTeamAccess(options: TeamAccessOptions): TeamAccess {
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const staleMs = options.staleMs ?? DEFAULT_STALE_MS;
  const missRefreshMs = options.missRefreshMs ?? DEFAULT_MISS_REFRESH_MS;
  const now = options.now ?? Date.now;
  let cached: { at: number; payload: unknown } | null = null;
  let pending: Promise<TeamListRead> | null = null;
  let lastMissRefreshAt = Number.NEGATIVE_INFINITY;

  /** `fromCache` is true when no read was made for this answer. `force` skips the cache. */
  const load = async (force = false): Promise<TeamListRead> => {
    if (!force && cached && now() - cached.at < ttlMs) return { payload: cached.payload, checked: true, fromCache: true };
    if (!pending) {
      pending = (async () => {
        try {
          const payload = await options.readSettings();
          cached = { at: now(), payload: payload ?? null };
          return { payload: cached.payload, checked: true, fromCache: false };
        } catch {
          // A short outage keeps the last list that was read; with nothing to fall back on,
          // only the built-in users are known and the answer is marked as unchecked.
          if (cached && now() - cached.at < staleMs) return { payload: cached.payload, checked: true, fromCache: false };
          return { payload: null, checked: false, fromCache: false };
        } finally {
          pending = null;
        }
      })();
    }
    return pending;
  };

  return {
    async resolve(email: string) {
      const normalized = normalizeEmail(email);
      if (!normalized) return { role: null, label: "", checked: true };
      if (normalized === MAIN_ADMIN_EMAIL) {
        // The main admin never depends on the settings document being readable.
        const label = cached ? findTeamUser(normalized, cached.payload)?.label : "";
        return { role: "admin", label: label || DEFAULT_ACCESS_USERS[0].label, checked: true };
      }
      let list = await load();
      let user = findTeamUser(normalized, list.payload);
      // "Not on the team" from a cached list may be out of date: a member added a moment ago
      // through another instance is not in it yet. Read the list again before refusing, but at
      // most once per `missRefreshMs`, so a stranger cannot cause a read with every request.
      if (!user && list.fromCache && now() - lastMissRefreshAt >= missRefreshMs) {
        lastMissRefreshAt = now();
        list = await load(true);
        user = findTeamUser(normalized, list.payload);
      }
      return { role: user?.role || null, label: user?.label || "", checked: list.checked };
    },
    invalidate() {
      cached = null;
    }
  };
}

/** Reads the team settings payload through the backend's configured sync storage. */
export async function readTeamSettingsPayload(): Promise<unknown> {
  if (syncProvider() === "none") throw new Error("Cloud sync is not configured.");
  const file = await readSyncJson("settings", "");
  const envelope = file?.data && typeof file.data === "object" ? file.data as { payload?: unknown } : null;
  return envelope?.payload ?? null;
}

const defaultTeamAccess = createTeamAccess({ readSettings: readTeamSettingsPayload });

export function resolveTeamRole(email: string) {
  return defaultTeamAccess.resolve(email);
}

/** Call after the settings document is saved through this backend. */
export function invalidateTeamAccessCache() {
  defaultTeamAccess.invalidate();
}

/**
 * Who is calling, and may they do this? 401 without a valid sign-in, 403 for a signed-in
 * account that is not on the team or whose role is too low, 503 when membership could not
 * be checked.
 */
export async function authorizeTeamRequest(
  headers: IncomingHttpHeaders,
  requirement: TeamAccessRequirement,
  access: TeamAccess = defaultTeamAccess,
  verify: (headers: IncomingHttpHeaders) => Promise<VerifiedIdentity> = verifyRequestIdentity
): Promise<TeamAuthorization> {
  const identity = await verify(headers);
  if (!identity.ok) return { ok: false, status: identity.status, error: identity.error };
  return authorizeTeamIdentity(identity, requirement, access);
}

export async function authorizeTeamIdentity(
  identity: { email: string; accountId?: string },
  requirement: TeamAccessRequirement,
  access: TeamAccess = defaultTeamAccess
): Promise<TeamAuthorization> {
  const email = normalizeEmail(identity.email);
  const resolution = await access.resolve(email);
  if (!resolution.role) {
    return resolution.checked
      ? { ok: false, status: 403, error: NOT_A_MEMBER_ERROR }
      : { ok: false, status: 503, error: ACCESS_UNCHECKED_ERROR };
  }
  if (!roleMeets(resolution.role, requirement)) {
    return {
      ok: false,
      status: 403,
      error: requirement === "admin"
        ? "Only a Cook Book admin can do this."
        : "Your Cook Book role is view only, so you cannot make changes."
    };
  }
  return {
    ok: true,
    email,
    role: resolution.role,
    name: resolution.label.trim() || email,
    accountId: identity.accountId || ""
  };
}

function normalizeEmail(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
