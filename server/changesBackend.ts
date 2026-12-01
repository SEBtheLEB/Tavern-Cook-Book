import path from "node:path";
import {
  configuredChangeProjects,
  handleChangesRequest,
  type ChangesHttpRequest,
  type ChangesHttpResult,
  type ChangeStore
} from "./changeRequests.js";
import { createFileChangeStore } from "./changeStoreFile.js";
import { createSupabaseChangeStore } from "./changeStoreSupabase.js";
import { isSupabaseConfigured } from "./syncStore.js";
import { authorizeTeamRequest } from "./teamAccess.js";

export type ChangeStoreKind = "file" | "supabase" | "none";

/** Where local development keeps game changes when nothing else is configured. Ignored by Git. */
export const LOCAL_CHANGES_DIRECTORY = ".tavern-changes";

/**
 * Which store `/api/changes` uses:
 *
 * 1. `TAVERN_CHANGES_DIR` set: that folder (local development and tests).
 * 2. Supabase configured: the Supabase tables.
 * 3. Not production: `.tavern-changes` in the working directory.
 * 4. Otherwise none, and the API answers "Game changes are not set up yet."
 */
export function changeStoreChoice(env: NodeJS.ProcessEnv = process.env, supabaseConfigured = isSupabaseConfigured()): {
  kind: ChangeStoreKind;
  directory: string;
} {
  const directory = String(env.TAVERN_CHANGES_DIR || "").trim();
  if (directory) return { kind: "file", directory: path.resolve(directory) };
  if (supabaseConfigured) return { kind: "supabase", directory: "" };
  if (env.NODE_ENV !== "production") return { kind: "file", directory: path.resolve(LOCAL_CHANGES_DIRECTORY) };
  return { kind: "none", directory: "" };
}

let cached: { key: string; store: ChangeStore | null } | null = null;

export function defaultChangeStore(): ChangeStore | null {
  const choice = changeStoreChoice();
  const key = `${choice.kind}:${choice.directory}`;
  if (cached?.key === key) return cached.store;
  const store = choice.kind === "file"
    ? createFileChangeStore(choice.directory)
    : choice.kind === "supabase" ? createSupabaseChangeStore() : null;
  cached = { key, store };
  return store;
}

/** `/api/changes` with this deployment's store, team roles and project list. */
export function handleChangesApiRequest(request: ChangesHttpRequest): Promise<ChangesHttpResult> {
  return handleChangesRequest(request, {
    store: defaultChangeStore(),
    authorize: authorizeTeamRequest,
    projects: configuredChangeProjects()
  });
}
