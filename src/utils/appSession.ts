import type { AccessRole } from "../types";

export interface AppSessionResult {
  ok: boolean;
  email: string;
  error: string;
  /** The role the server resolved from the team settings. `null` = not on the team (or not known, see `accessChecked`). */
  role: AccessRole | null;
  /** True when the server could read the team list, so `role` is its answer and not a guess. */
  accessChecked: boolean;
}

export async function fetchAppSession(): Promise<AppSessionResult> {
  return sessionRequest("GET");
}

export async function createAppSession(googleCredential: string): Promise<AppSessionResult> {
  return sessionRequest("POST", googleCredential);
}

export async function endAppSession() {
  try {
    await fetch("/api/session", { method: "DELETE", credentials: "same-origin", cache: "no-store" });
  } catch {
    // Local account state is still cleared even if the server is unreachable.
  }
}

async function sessionRequest(method: "GET" | "POST", googleCredential = ""): Promise<AppSessionResult> {
  try {
    const response = await fetch("/api/session", {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: googleCredential ? { Authorization: `Bearer ${googleCredential}` } : undefined
    });
    const payload = await response.json().catch(() => ({})) as {
      ok?: boolean;
      email?: string;
      error?: string;
      role?: unknown;
      accessChecked?: unknown;
    };
    const ok = response.ok && Boolean(payload.ok);
    const role = normalizeSessionRole(payload.role);
    return {
      ok,
      email: String(payload.email || "").trim().toLowerCase(),
      error: String(payload.error || (response.ok ? "" : "Secure Cookbook session could not be created.")),
      role,
      // An older backend sends no role at all; that is "not checked", never "not a member".
      accessChecked: ok && (role !== null || payload.accessChecked === true)
    };
  } catch {
    return { ok: false, email: "", error: "Secure Cookbook session backend is not responding.", role: null, accessChecked: false };
  }
}

function normalizeSessionRole(value: unknown): AccessRole | null {
  return value === "admin" || value === "editor" || value === "freelancer" || value === "viewer" ? value : null;
}
