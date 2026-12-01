import type { IncomingHttpHeaders } from "node:http";
import { ACADEMY_PLACE_MIGRATION_ID, ACADEMY_PLACE_PAGE } from "../src/data/academyPlacePage.js";
import { verifyRequestIdentity, type VerifiedIdentity } from "./authSession.js";
import {
  readSyncJson,
  supabaseTable,
  syncBranch,
  syncProvider,
  syncRepo,
  writeSyncJson,
  type SyncEnvelope,
  type SyncScope
} from "./syncStore.js";
import {
  authorizeTeamIdentity,
  invalidateTeamAccessCache,
  MAIN_ADMIN_EMAIL,
  type TeamAccessRequirement,
  type TeamRole
} from "./teamAccess.js";

interface SyncRequest {
  method: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body?: unknown;
}

interface SyncResult {
  status: number;
  body: unknown;
}

export function getSyncHealth() {
  const provider = syncProvider();
  return {
    ok: provider !== "none",
    configured: provider !== "none",
    provider,
    repo: provider === "github" ? syncRepo() : undefined,
    branch: provider === "github" ? syncBranch() : undefined,
    table: provider === "supabase" ? supabaseTable() : undefined
  };
}

/**
 * What a caller needs for each sync document. Nothing here is public: the read-only public
 * viewer is built from `public/lore-data.json`, not from this endpoint.
 */
export function syncAccessRequirement(scope: SyncScope, method: string): TeamAccessRequirement {
  if (scope === "published") return method === "POST" ? "edit" : "member";
  if (scope === "settings") return method === "POST" ? "admin" : "member";
  return "member";
}

export async function handleSyncRequest(request: SyncRequest): Promise<SyncResult> {
  const url = new URL(request.url || "/api/sync", "http://localhost");
  const scope = normalizeScope(url.searchParams.get("scope"));

  if (!scope) {
    return json(400, { error: "Missing sync scope." });
  }

  if (scope === "health") {
    return json(200, getSyncHealth());
  }

  if (request.method !== "GET" && request.method !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  const identity = await verifyGoogleCredential(request.headers);
  if (!identity.ok) {
    return json(identity.status, { error: identity.error });
  }

  if (syncProvider() === "none") {
    return json(503, {
      error: "Cloud sync is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel, or keep TAVERN_SYNC_GITHUB_TOKEN as the fallback.",
      configured: false
    });
  }

  // The role comes from the team settings document, never from the request.
  const access = await authorizeTeamIdentity(identity, syncAccessRequirement(scope, request.method));
  if (!access.ok) {
    const error = access.status === 403 && scope === "settings" && request.method === "POST"
      ? "Only the STL Productionz admin can save team settings."
      : access.error;
    return json(access.status, { error });
  }

  try {
    if (request.method === "GET") {
      return await handleGet(scope, url, access.email);
    }
    return await handlePost(scope, request.body, access.email, access.role);
  } catch (error) {
    return json(500, {
      error: error instanceof Error ? error.message : "Cloud sync failed."
    });
  }
}

async function handleGet(scope: SyncScope, url: URL, signedInEmail: string): Promise<SyncResult> {
  const email = normalizeEmail(url.searchParams.get("email") || signedInEmail);
  if (scope === "user" && email !== signedInEmail) {
    return json(403, { error: "You can only read your own draft sync file." });
  }

  let file = await readSyncJson(scope, email);
  if (scope === "published" && file?.data) {
    const repaired = repairPublishedStoryJourney(file.data);
    if (repaired.changed) {
      const result = await writeSyncJson(scope, email, repaired.envelope, "Repair structured Story Journey Place pages");
      file = { data: repaired.envelope, version: result.version };
    }
  }
  return json(200, {
    ok: true,
    configured: true,
    envelope: file?.data || null,
    provider: syncProvider(),
    sha: file?.version || ""
  });
}

export function repairPublishedStoryJourney(value: unknown): { changed: boolean; envelope: SyncEnvelope } {
  const envelope = objectRecord(value);
  const payload = objectRecord(envelope?.payload);
  const database = objectRecord(payload?.database);
  const storyJourney = objectRecord(database?.storyJourney);
  const migrations = stringArray(storyJourney?.contentMigrations);
  const academyPage = recordArray(storyJourney?.guideCollections)
    .flatMap((collection) => recordArray(collection.pages))
    .find((page) => page.id === "place-imperial-culinary-academy-of-ovenhold");
  const academyIsStructured = academyPage?.pageType === "place" && Boolean(objectRecord(academyPage.place));

  if (!envelope || !payload || !database || !storyJourney || (migrations.includes(ACADEMY_PLACE_MIGRATION_ID) && academyIsStructured)) {
    return {
      changed: false,
      envelope: {
        updatedAt: String(envelope?.updatedAt || ""),
        updatedBy: String(envelope?.updatedBy || ""),
        payload: payload || {}
      }
    };
  }

  const guideCollections = recordArray(storyJourney.guideCollections).map((collection) => {
    const pages = recordArray(collection.pages);
    const academyIndex = pages.findIndex((page) => (
      page.id === ACADEMY_PLACE_PAGE.id
      || String(page.title || "").trim().toLowerCase() === ACADEMY_PLACE_PAGE.title.toLowerCase()
    ));
    if (academyIndex < 0 && collection.id !== "places") return collection;

    const nextPages = [...pages];
    if (academyIndex >= 0) nextPages[academyIndex] = structuredClone(ACADEMY_PLACE_PAGE) as unknown as Record<string, unknown>;
    else nextPages.push(structuredClone(ACADEMY_PLACE_PAGE) as unknown as Record<string, unknown>);
    return { ...collection, pages: nextPages };
  });
  const contentMigrations = [...new Set([...migrations, ACADEMY_PLACE_MIGRATION_ID])];

  return {
    changed: true,
    envelope: {
      updatedAt: new Date().toISOString(),
      updatedBy: "system-story-migration",
      payload: {
        ...payload,
        database: {
          ...database,
          storyJourney: {
            ...storyJourney,
            guideCollections,
            contentMigrations
          }
        }
      }
    }
  };
}

async function handlePost(scope: SyncScope, body: unknown, signedInEmail: string, role: TeamRole): Promise<SyncResult> {
  if (scope === "health") return json(405, { error: "Health is read-only." });
  if (scope === "settings" && role !== "admin" && signedInEmail !== MAIN_ADMIN_EMAIL) {
    return json(403, { error: "Only the STL Productionz admin can save team settings." });
  }

  const requestedPayload = readPayload(body);
  const requestedEmail = normalizeEmail(readBodyEmail(body) || signedInEmail);

  if (scope === "user" && requestedEmail !== signedInEmail) {
    return json(403, { error: "You can only save your own draft sync file." });
  }

  const existing = scope === "published" ? await readSyncJson(scope, requestedEmail) : null;

  // Optional precondition: a caller that says which version it edited is refused when the
  // stored copy has moved on, and gets the current copy back instead of overwriting it.
  const ifUpdatedAt = readIfUpdatedAt(body);
  if (scope === "published" && ifUpdatedAt !== null) {
    const storedUpdatedAt = envelopeUpdatedAt(existing?.data);
    if (!sameInstant(ifUpdatedAt, storedUpdatedAt)) {
      return json(409, {
        error: "The team Cook Book changed since you loaded it. Load the latest copy and try again.",
        envelope: existing?.data || null
      });
    }
  }

  const payload = scope === "published"
    ? preserveNewerDatabaseRecords(
        preserveStructuredStoryGuidePages(requestedPayload, existing?.data),
        existing?.data
      )
    : requestedPayload;
  const envelope: SyncEnvelope = {
    updatedAt: new Date().toISOString(),
    updatedBy: signedInEmail,
    payload
  };
  const result = await writeSyncJson(scope, requestedEmail, envelope, commitMessage(scope, signedInEmail));
  if (scope === "settings") invalidateTeamAccessCache();
  return json(200, {
    ok: true,
    configured: true,
    envelope,
    provider: syncProvider(),
    skipped: result.skipped,
    sha: result.version
  });
}

function readIfUpdatedAt(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const value = (body as { ifUpdatedAt?: unknown }).ifUpdatedAt;
  return typeof value === "string" ? value.trim() : null;
}

function envelopeUpdatedAt(envelope: unknown) {
  const value = objectRecord(envelope)?.updatedAt;
  return typeof value === "string" ? value.trim() : "";
}

/** Same moment, whichever way the timestamp is written (`Z` or `+00:00`, with or without milliseconds). */
export function sameInstant(left: string, right: string) {
  if (left === right) return true;
  if (!left || !right) return false;
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  return Number.isFinite(leftTime) && Number.isFinite(rightTime) && leftTime === rightTime;
}

export function preserveStructuredStoryGuidePages(incomingPayload: unknown, existingEnvelope: unknown) {
  const incomingPayloadRecord = objectRecord(incomingPayload);
  const incomingDatabase = objectRecord(incomingPayloadRecord?.database);
  const incomingStoryJourney = objectRecord(incomingDatabase?.storyJourney);
  const existingPayload = objectRecord(objectRecord(existingEnvelope)?.payload);
  const existingDatabase = objectRecord(existingPayload?.database);
  const existingStoryJourney = objectRecord(existingDatabase?.storyJourney);
  const incomingCollections = recordArray(incomingStoryJourney?.guideCollections);
  const existingCollections = recordArray(existingStoryJourney?.guideCollections);
  if (!incomingPayloadRecord || !incomingDatabase || !incomingStoryJourney || !incomingCollections.length || !existingCollections.length) {
    return incomingPayload;
  }

  const existingPages = new Map<string, Record<string, unknown>>();
  existingCollections.forEach((collection) => {
    recordArray(collection.pages).forEach((page) => {
      const id = String(page.id || "").trim();
      if (id) existingPages.set(id, page);
    });
  });

  let changed = false;
  const guideCollections = incomingCollections.map((collection) => {
    const pages = recordArray(collection.pages).map((page) => {
      const previous = existingPages.get(String(page.id || "").trim());
      if (!previous || previous.pageType !== "place" || !objectRecord(previous.place)) return page;
      if (page.pageType === "place" && objectRecord(page.place)) return page;
      changed = true;
      return {
        ...page,
        pageType: "place",
        place: previous.place
      };
    });

    if (collection.id === "places") {
      const academyPage = existingPages.get(ACADEMY_PLACE_PAGE.id);
      const includesAcademy = pages.some((page) => page.id === ACADEMY_PLACE_PAGE.id);
      if (academyPage?.pageType === "place" && objectRecord(academyPage.place) && !includesAcademy) {
        pages.push(academyPage);
        changed = true;
      }
    }
    return { ...collection, pages };
  });

  const existingMigrations = stringArray(existingStoryJourney?.contentMigrations);
  const incomingMigrations = stringArray(incomingStoryJourney.contentMigrations);
  const contentMigrations = [...new Set([...existingMigrations, ...incomingMigrations])];
  if (contentMigrations.length !== incomingMigrations.length) changed = true;
  if (!changed) return incomingPayload;

  return {
    ...incomingPayloadRecord,
    database: {
      ...incomingDatabase,
      storyJourney: {
        ...incomingStoryJourney,
        guideCollections,
        contentMigrations
      }
    }
  };
}

export function preserveNewerDatabaseRecords(incomingPayload: unknown, existingEnvelope: unknown) {
  const incomingPayloadRecord = objectRecord(incomingPayload);
  const incomingDatabase = objectRecord(incomingPayloadRecord?.database);
  const existingPayload = objectRecord(objectRecord(existingEnvelope)?.payload);
  const existingDatabase = objectRecord(existingPayload?.database);
  if (!incomingPayloadRecord || !incomingDatabase || !existingDatabase) return incomingPayload;

  const mergeRecordArray = (incomingValue: unknown, existingValue: unknown) => {
    const existingById = new Map(recordArray(existingValue).map((record) => [String(record.id || ""), record]));
    return recordArray(incomingValue).map((record) => {
      const previous = existingById.get(String(record.id || ""));
      return previous && recordUpdatedAt(previous) > recordUpdatedAt(record) ? previous : record;
    });
  };

  const incomingWorldBuilding = objectRecord(incomingDatabase.worldBuilding);
  const existingWorldBuilding = objectRecord(existingDatabase.worldBuilding);
  const worldBuilding: Record<string, unknown> = { ...(incomingWorldBuilding || {}) };
  if (existingWorldBuilding) {
    Object.keys(worldBuilding).forEach((category) => {
      if (Array.isArray(worldBuilding[category])) {
        worldBuilding[category] = mergeRecordArray(worldBuilding[category], existingWorldBuilding[category]);
      }
    });
  }

  return {
    ...incomingPayloadRecord,
    database: {
      ...incomingDatabase,
      entries: mergeRecordArray(incomingDatabase.entries, existingDatabase.entries),
      bestiary: mergeRecordArray(incomingDatabase.bestiary, existingDatabase.bestiary),
      bestiaryCategoryVaults: mergeRecordArray(incomingDatabase.bestiaryCategoryVaults, existingDatabase.bestiaryCategoryVaults),
      worldBuilding
    }
  };
}

function recordUpdatedAt(record: Record<string, unknown>) {
  const timestamp = Date.parse(String(record.updatedAt || ""));
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function recordArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.flatMap((item) => {
        const record = objectRecord(item);
        return record ? [record] : [];
      })
    : [];
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((item) => String(item || "").trim()).filter(Boolean)
    : [];
}

export async function verifyGoogleCredential(headers: IncomingHttpHeaders): Promise<VerifiedIdentity> {
  return verifyRequestIdentity(headers);
}

function commitMessage(scope: SyncScope, email: string) {
  if (scope === "published") return `Publish Tavern Cook Book changes from ${email}`;
  if (scope === "settings") return `Update Tavern Cook Book team settings from ${email}`;
  return `Autosave Tavern Cook Book draft for ${email}`;
}

function readPayload(body: unknown) {
  if (!body || typeof body !== "object") return {};
  const payload = (body as { payload?: unknown }).payload;
  return payload && typeof payload === "object" ? payload : {};
}

function readBodyEmail(body: unknown) {
  if (!body || typeof body !== "object") return "";
  return typeof (body as { email?: unknown }).email === "string" ? String((body as { email?: unknown }).email) : "";
}

function normalizeScope(scope: string | null): SyncScope | "" {
  if (scope === "published" || scope === "user" || scope === "settings" || scope === "health") return scope;
  return "";
}

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function json(status: number, body: unknown): SyncResult {
  return { status, body };
}
