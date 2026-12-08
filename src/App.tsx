import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Suspense, lazy } from "react";
import type {
  ActiveView,
  AssistantChangedTarget,
  BestiaryCategoryArtVault,
  BestiaryCreature,
  FavoriteKind,
  GoogleAccountUser,
  LoreDatabase,
  LoreEntry,
  StoryReference,
  ThemeMode,
  ViewConfig,
  WorldBuildingFocusTarget
} from "./types";
import { createStarterDatabase } from "./data/starterData";
import { mainNavigation } from "./data/navigation";
import { createBlankEntry, normalizeEntry, slugify } from "./utils/entries";
import { announceLocalEntryChanges } from "./utils/gameChanges";
import { createBlankBestiaryCreature, normalizeBestiaryCategoryArtVault, normalizeBestiaryCreature } from "./utils/bestiary";
import {
  DATABASE_KEY,
  THEME_KEY,
  loadDatabase,
  loadTheme,
  migrateDatabase,
  sanitizeDatabaseForPersistence,
  saveDatabase,
  saveTheme
} from "./utils/storage";
import { searchEntries } from "./utils/search";
import { richTextToPlainText } from "./utils/richText";
import {
  createStoryReference,
  createStoryReferenceId,
  createStoryReferenceVersion,
  normalizeGlossaryTerm,
  normalizeLinkedStoryReferenceIds,
  normalizeStoryReference,
  type StoryReferenceBacklink,
  type StoryReferenceDraftInput
} from "./utils/storyReferences";
import { AssignmentProvider } from "./components/AssignmentSystem";
import { AssignmentHandoffPage } from "./components/AssignmentHandoffPage";
import { ArtRequestPage } from "./components/ArtRequestPage";
import { artRequestIdFromLocation } from "./utils/artRequests";
import { ArtDirectionPage } from "./components/ArtDirectionPage";
import { ArtVaultDashboard } from "./components/ArtVaultDashboard";
import type { ArtBinderInitialFilter, ArtBinderKind, ArtBinderSessionState } from "./components/ArtBinderPage";
import { AccessGate } from "./components/AccessGate";
import { WorkshopModeBadge } from "./components/WorkshopModeBadge";
import { GoogleSessionGuard } from "./components/GoogleSessionGuard";
import { AssistantPanel } from "./components/AssistantPanel";
import { BestiaryPage } from "./components/BestiaryPage";
import { CharacterDetailPage } from "./components/CharacterDetailPage";
import { Dashboard } from "./components/Dashboard";
import { DriveAwareImage } from "./components/DriveAwareImage";
import { EntryGrid } from "./components/EntryGrid";
import { EntryModal } from "./components/EntryModal";
import { GameChangesPage } from "./components/GameChangesPage";
import { GameChangesProvider } from "./components/GameChangesProvider";
import { FavoritesPage } from "./components/FavoritesPage";
import { HubPage } from "./components/HubPage";
import { Icon } from "./components/Icon";
import { PantryPage } from "./components/PantryPage";
import { ProfilePage } from "./components/ProfilePage";
import { QuestDashboard } from "./components/QuestDashboard";
import { RoadmapPage } from "./components/roadmap/RoadmapPage";
import { SearchResults } from "./components/SearchResults";
import { SecretsView } from "./components/SecretsView";
import { SettingsPage } from "./components/SettingsPage";
import { Sidebar } from "./components/Sidebar";
import { StoryPage } from "./components/StoryPage";
import { StoryJourneyPage } from "./components/StoryJourneyPage";
import { GAME_SCRIPT_STORY_JOURNEY } from "./data/gameScriptStoryJourney";
import {
  loadStoryJourneyEdition,
  saveStoryJourneyEdition,
  type StoryJourneyEditionId
} from "./utils/storyJourneyEditions";
import { StoryFocusMenu } from "./components/StoryFocusMenu";
import { SpriteSheetAnimatorPage } from "./components/SpriteSheetAnimatorPage";
import { SyncPublishModal } from "./components/SyncPublishModal";
import { TimelineView } from "./components/TimelineView";
import { TopBar } from "./components/TopBar";
import { WorldBuildingPage } from "./components/WorldBuildingPage";
import { RealtimeCollaborationContext, realtimeTargetKey } from "./components/RealtimeCollaborationContext";
import { RealtimeRoomBridge, type RealtimeDatabaseResetter, type RealtimePresenceUpdater, type RealtimePublisher } from "./components/RealtimeRoomBridge";
import { buildLoreKeywords, LoreKeywordProvider } from "./components/LoreKeywordText";
import { buildArtVaultDashboardStats } from "./utils/artVaultDashboard";
import {
  clearGoogleAccount,
  decodeGoogleCredential,
  disableGoogleAutoSelect,
  getGoogleUserAccess,
  loadGoogleCredential,
  loadGoogleAccount,
  roleCanAccessSettings,
  roleCanEdit,
  saveAccessUsers,
  saveGoogleAccount,
  saveGoogleCredential
} from "./utils/accessControl";
import { createAppSession, endAppSession, fetchAppSession } from "./utils/appSession";
import { getHiddenTabsForAccessUser, loadAppSyncSettings, normalizeAppSyncSettings, saveAppSyncSettings } from "./utils/appSettings";
import {
  databaseSyncHash,
  fetchCloudHealth,
  fetchPublishedDatabase,
  fetchRemoteAppSettings,
  fetchUserDraft,
  loadPublishedSyncState,
  savePublishedDatabase,
  savePublishedSyncState,
  saveRemoteAppSettings,
  saveUserDraft
} from "./utils/cloudSync";
import { isDesktopBrowserAuthRequest, signOutOfDesktopHost } from "./utils/desktopShell";
import { isFavorite as favoriteIncludes, loadFavorites, saveFavorites, toggleFavorite } from "./utils/favorites";
import { listenForLauncherProgressRequests, listenForLauncherSession } from "./utils/launcherBridge";
import {
  cacheWorkshopSnapshot,
  chooseOfflineDatabase,
  loadOfflineBase,
  loadWorkshopSnapshot,
  saveOfflineBase,
  workshopMode
} from "./utils/workshopRuntime";
import { hydrateDatabaseSpriteAnimationSnapshots } from "./utils/spriteAnimationSlots";
import {
  applySelectedPublishChanges,
  buildPublishChanges,
  type PublishChange,
  type PublishChangeKind
} from "./utils/publishDiff";
import type { RealtimeTarget, RealtimeUserSummary } from "./utils/realtimeCollaboration";
import {
  type AssignmentRecord,
  type QuestCategory,
  type TeamMember,
  type UserProfile,
  getAssignments,
  getAssignmentsForUser,
  getQuestCategories,
  getTeamMemberForGoogleUser,
  getTeamMembers,
  getUserProfiles,
  saveAssignments,
  saveQuestCategories,
  saveTeamMembers,
  saveUserProfiles,
  syncTeamMembersWithAccessUsers
} from "./utils/assignments";

const DevelopmentBoardPage = lazy(() =>
  import("./components/DevelopmentBoardPage").then((module) => ({ default: module.DevelopmentBoardPage }))
);
const CombatPage = lazy(() =>
  import("./components/CombatPage").then((module) => ({ default: module.CombatPage }))
);

const extraViews: ViewConfig[] = [
  {
    id: "timeline",
    label: "Timeline",
    description: "True, player, quest, and emotional chronology.",
    icon: "GitBranch"
  },
  {
    id: "secrets",
    label: "Secrets / Who Knows What",
    description: "Canon facts, who knows, who suspects, and reveal timing.",
    icon: "EyeOff"
  },
  {
    id: "recipes",
    label: "Recipes & Food Magic",
    description: "Meals, recipes, food magic, broths, ales, and corrupted dishes.",
    icon: "Soup"
  },
  {
    id: "ingredients",
    label: "Ingredients",
    description: "Ingredients, enemy drops, slime gels, and prepared food parts.",
    icon: "Wheat"
  },
  {
    id: "items",
    label: "Items & Artifacts",
    description: "Tools, artifacts, collectibles, inventory items, and magical objects.",
    icon: "Package"
  },
  {
    id: "enemies",
    label: "Enemies & Creatures",
    description: "Creatures, bosses, drops, bug enemies, slimes, and behaviors.",
    icon: "Swords"
  },
  {
    id: "factions",
    label: "Factions & Cultures",
    description: "Kingdoms, cultures, cults, naming issues, and world philosophies.",
    icon: "Landmark"
  }
];

const allViews = [...mainNavigation, ...extraViews];

interface DetailReturnTarget {
  activeView: ActiveView;
  selectedEntryId: string | null;
  selectedBestiaryCreatureId: string;
  selectedReferenceKeyword: string;
  favoritesOpen: boolean;
  artVaultDashboardOpen: boolean;
  artBinderOpen: boolean;
  artBinderFilter: ArtBinderInitialFilter | null;
  questDashboardOpen: boolean;
  profileOpen: boolean;
  scrollY: number;
}

interface AppSessionUiState {
  activeView: ActiveView;
  selectedEntryId: string | null;
  selectedBestiaryCreatureId: string;
  selectedReferenceKeyword: string;
  searchQuery: string;
  committedSearch: string;
  artVaultDashboardOpen: boolean;
  artBinderOpen: boolean;
  artBinderFilter: ArtBinderInitialFilter | null;
  artBinderSessionState: ArtBinderSessionState | null;
  favoritesOpen: boolean;
  questDashboardOpen: boolean;
  profileOpen: boolean;
  worldBuildingFocus: Omit<WorldBuildingFocusTarget, "nonce"> | null;
  scrollY: number;
}

interface CloudSyncUiState {
  phase: "idle" | "loading" | "saving" | "saved" | "publishing" | "offline" | "needsAuth";
  message: string;
  lastSavedAt: string;
  configured: boolean;
}

interface IncomingSyncConflict extends Pick<PublishChange, "kind" | "title" | "moduleLabel" | "summary" | "entryId" | "creatureId" | "vaultId" | "worldCategory" | "worldEntryId"> {
  id: string;
}

interface SyncConflictReview {
  conflicts: IncomingSyncConflict[];
  teamDatabase: LoreDatabase;
  teamUpdatedAt: string;
}

interface AdminBaselineReview {
  localDatabase: LoreDatabase;
  teamDatabase: LoreDatabase;
  teamUpdatedAt: string;
}

const EXPLICIT_REMOVALS_KEY = "tavern-cook-book:explicit-removals";
const PENDING_TEAM_CHANGE_KEY = "tavern-cook-book:pending-team-change";
const APP_SESSION_UI_KEY = "tavern-cook-book:session-ui-state";
const LIVE_TEAM_SYNC = true;
const REALTIME_DATABASE_SYNC = false;
const LIVE_SYNC_AUTOSAVE_DELAY_MS = 250;
const LIVE_SYNC_POLL_MS = 5000;
const LIVE_BACKUP_SAVE_DELAY_MS = 12_000;
const PENDING_TEAM_CHANGE_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function loadAppSessionUiState(): AppSessionUiState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(APP_SESSION_UI_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppSessionUiState>;
    const activeView = normalizeSessionActiveView(parsed.activeView);
    return {
      activeView,
      selectedEntryId: typeof parsed.selectedEntryId === "string" ? parsed.selectedEntryId : null,
      selectedBestiaryCreatureId: typeof parsed.selectedBestiaryCreatureId === "string" ? parsed.selectedBestiaryCreatureId : "",
      selectedReferenceKeyword: typeof parsed.selectedReferenceKeyword === "string" ? parsed.selectedReferenceKeyword : "",
      searchQuery: typeof parsed.searchQuery === "string" ? parsed.searchQuery : "",
      committedSearch: typeof parsed.committedSearch === "string" ? parsed.committedSearch : "",
      artVaultDashboardOpen: Boolean(parsed.artVaultDashboardOpen),
      artBinderOpen: Boolean(parsed.artBinderOpen),
      artBinderFilter: normalizeSessionArtBinderFilter(parsed.artBinderFilter),
      artBinderSessionState: normalizeSessionArtBinderState(parsed.artBinderSessionState),
      favoritesOpen: Boolean(parsed.favoritesOpen),
      questDashboardOpen: Boolean(parsed.questDashboardOpen),
      profileOpen: Boolean(parsed.profileOpen),
      worldBuildingFocus: normalizeSessionWorldFocus(parsed.worldBuildingFocus),
      scrollY: clampSessionScroll(parsed.scrollY)
    };
  } catch {
    return null;
  }
}

function saveAppSessionUiState(state: AppSessionUiState) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(APP_SESSION_UI_KEY, JSON.stringify(state));
  } catch {
    // Session state is only a convenience layer; storage failures should never block editing.
  }
}

function clearAppSessionUiState() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(APP_SESSION_UI_KEY);
  } catch {
    // Ignore session cleanup failures.
  }
}

function normalizeSessionActiveView(value: unknown): ActiveView {
  const candidate = String(value || "");
  if (candidate === "story") return "storyJourney";
  return allViews.some((view) => view.id === candidate) ? candidate as ActiveView : "dashboard";
}

function normalizeSessionArtBinderFilter(value: unknown): ArtBinderInitialFilter | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<ArtBinderInitialFilter>;
  const kind = normalizeArtBinderKind(String(source.kind || ""));
  return {
    kind,
    groupKey: typeof source.groupKey === "string" ? source.groupKey : undefined,
    subjectId: typeof source.subjectId === "string" ? source.subjectId : undefined,
    category: typeof source.category === "string" ? source.category : undefined,
    sectionId: typeof source.sectionId === "string" ? source.sectionId : undefined,
    slotId: typeof source.slotId === "string" ? source.slotId : undefined,
    focusNonce: typeof source.focusNonce === "number" ? source.focusNonce : undefined
  };
}

function normalizeSessionArtBinderState(value: unknown): ArtBinderSessionState | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<ArtBinderSessionState>;
  const statusFilter = String(source.statusFilter || "");
  return {
    kindFilter: normalizeArtBinderKind(String(source.kindFilter || "")),
    subjectGroupFilter: typeof source.subjectGroupFilter === "string" ? source.subjectGroupFilter : "all",
    subjectFilter: typeof source.subjectFilter === "string" ? source.subjectFilter : "all",
    categoryFilter: typeof source.categoryFilter === "string" ? source.categoryFilter : "all",
    statusFilter: ["All", "Missing", "WIP", "Final", "Needs Revision"].includes(statusFilter) ? statusFilter : "All",
    search: typeof source.search === "string" ? source.search : "",
    collapsedCategories: Array.isArray(source.collapsedCategories)
      ? source.collapsedCategories.filter((category): category is string => typeof category === "string")
      : []
  };
}

function normalizeSessionWorldFocus(value: unknown): Omit<WorldBuildingFocusTarget, "nonce"> | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Partial<WorldBuildingFocusTarget>;
  if (!isWorldBuildingCategoryId(source.category) || typeof source.entryId !== "string") return null;
  return {
    category: source.category,
    entryId: source.entryId
  };
}

function isWorldBuildingCategoryId(value: unknown): value is WorldBuildingFocusTarget["category"] {
  return [
    "locations",
    "cultures",
    "factions",
    "timeline",
    "magicSystems",
    "foodAndRecipes",
    "creatureLinks",
    "characterLinks",
    "myths",
    "items",
    "quests",
    "rules",
    "mysteries",
    "glossary"
  ].includes(String(value || ""));
}

function clampSessionScroll(value: unknown) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue < 0) return 0;
  return Math.min(numericValue, 2_000_000);
}

function buildWorkshopProgress(database: LoreDatabase, currentUser: GoogleAccountUser) {
  const totalEntries = database.entries.length + database.bestiary.length;
  const completedEntries =
    database.entries.filter((entry) => ["Canon", "Soft Canon", "Playtest Scope"].includes(entry.status)).length +
    database.bestiary.length;
  const total = Math.max(totalEntries, 1);
  return {
    percent: Math.round((completedEntries / total) * 100),
    label: "Team cook book completion",
    completed: completedEntries,
    total,
    source: "Tavern Cook Book team sync"
  };
}

export default function App() {
  const hostedViewer = import.meta.env.VITE_READONLY_VIEWER === "true";
  // STL Workshop Offline Preview: never contacts team sync, sessions, realtime rooms or paid services.
  const workshopOffline = workshopMode === "offline";
  const remoteDisabled = hostedViewer || workshopOffline;
  const forcedReadOnly =
    hostedViewer || new URLSearchParams(window.location.search).get("readonly") === "1";
  const initialSessionUiRef = useRef<AppSessionUiState | null | undefined>(undefined);
  if (initialSessionUiRef.current === undefined) {
    initialSessionUiRef.current = hostedViewer ? null : loadAppSessionUiState();
  }
  const initialSessionUi = initialSessionUiRef.current;
  const [currentUser, setCurrentUser] = useState<GoogleAccountUser | null>(() => loadGoogleAccount());
  const [appSessionStatus, setAppSessionStatus] = useState<"checking" | "ready" | "needsAuth" | "signedOut">(
    currentUser ? "checking" : "signedOut"
  );
  const [appSessionRevision, setAppSessionRevision] = useState(0);
  const initialLocalDatabaseRef = useRef<LoreDatabase | null>(null);
  if (!initialLocalDatabaseRef.current) {
    initialLocalDatabaseRef.current = hostedViewer ? createStarterDatabase() : loadDatabase();
  }
  const [database, setLocalDatabase] = useState<LoreDatabase>(() =>
    hostedViewer || currentUser ? createStarterDatabase() : initialLocalDatabaseRef.current || loadDatabase()
  );
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [activeView, setActiveView] = useState<ActiveView>(() => initialSessionUi?.activeView || "dashboard");
  const [selectedEntry, setSelectedEntry] = useState<LoreEntry | null>(() =>
    initialSessionUi?.selectedEntryId
      ? database.entries.find((entry) => entry.id === initialSessionUi.selectedEntryId) || null
      : null
  );
  const [selectedBestiaryCreatureId, setSelectedBestiaryCreatureId] = useState(initialSessionUi?.selectedBestiaryCreatureId || "");
  const [searchQuery, setSearchQuery] = useState(initialSessionUi?.searchQuery || "");
  const [committedSearch, setCommittedSearch] = useState(initialSessionUi?.committedSearch || "");
  const [referenceQuery, setReferenceQuery] = useState("");
  const [selectedReferenceKeyword, setSelectedReferenceKeyword] = useState(initialSessionUi?.selectedReferenceKeyword || "");
  const [keywordPopup, setKeywordPopup] = useState("");
  const [artVaultDashboardOpen, setArtVaultDashboardOpen] = useState(Boolean(initialSessionUi?.artVaultDashboardOpen));
  const [artBinderOpen, setArtBinderOpen] = useState(Boolean(initialSessionUi?.artBinderOpen || initialSessionUi?.artBinderFilter));
  const [artBinderFilter, setArtBinderFilter] = useState<ArtBinderInitialFilter | null>(initialSessionUi?.artBinderFilter || null);
  const [artBinderSessionState, setArtBinderSessionState] = useState<ArtBinderSessionState | null>(initialSessionUi?.artBinderSessionState || null);
  const [characterToolVaultRequest, setCharacterToolVaultRequest] = useState<{ entryId: string; nonce: number } | null>(null);
  const [detailReturnTarget, setDetailReturnTarget] = useState<DetailReturnTarget | null>(null);
  const [favoritesOpen, setFavoritesOpen] = useState(Boolean(initialSessionUi?.favoritesOpen));
  const [questDashboardOpen, setQuestDashboardOpen] = useState(Boolean(initialSessionUi?.questDashboardOpen));
  const [profileOpen, setProfileOpen] = useState(Boolean(initialSessionUi?.profileOpen));
  const [tavernScribeOpen, setTavernScribeOpen] = useState(false);
  const [worldBuildingFocus, setWorldBuildingFocus] = useState<WorldBuildingFocusTarget | null>(
    initialSessionUi?.worldBuildingFocus ? { ...initialSessionUi.worldBuildingFocus, nonce: Date.now() } : null
  );
  const [storyReferenceFocusId, setStoryReferenceFocusId] = useState("");
  const [assignMode, setAssignMode] = useState(false);
  const [focusedAssignment, setFocusedAssignment] = useState<AssignmentRecord | null>(null);
  const [assignments, setAssignmentsState] = useState<AssignmentRecord[]>(() => {
    const localAssignments = getAssignments();
    return localAssignments.length ? localAssignments : database.assignments || [];
  });
  const [teamMembers, setTeamMembersState] = useState<TeamMember[]>(() => getTeamMembers());
  const [userProfiles, setUserProfilesState] = useState<UserProfile[]>(() => getUserProfiles());
  const [questCategories, setQuestCategoriesState] = useState<QuestCategory[]>(() => getQuestCategories());
  const [favorites, setFavorites] = useState(() => loadFavorites());
  const [publishedDatabase, setPublishedDatabase] = useState<LoreDatabase>(() => createStarterDatabase());
  const [publishedReady, setPublishedReady] = useState(false);
  const [teamSaveSignal, setTeamSaveSignal] = useState(0);
  const [appSyncSettings, setAppSyncSettings] = useState(() => loadAppSyncSettings());
  const [cloudSync, setCloudSync] = useState<CloudSyncUiState>({
    phase: "idle",
    message: "Cloud sync is waiting for sign-in.",
    lastSavedAt: "",
    configured: false
  });
  const [pushReviewOpen, setPushReviewOpen] = useState(false);
  const [pushMessage, setPushMessage] = useState("");
  const [pullingLatest, setPullingLatest] = useState(false);
  const [syncConflictReview, setSyncConflictReview] = useState<SyncConflictReview | null>(null);
  const [adminBaselineReview, setAdminBaselineReview] = useState<AdminBaselineReview | null>(null);
  const [adminBaselineSaving, setAdminBaselineSaving] = useState(false);
  const [lockedAccessNotice, setLockedAccessNotice] = useState<{ title: string; message: string } | null>(null);
  const [explicitRemovalIds, setExplicitRemovalIds] = useState<string[]>(() => loadExplicitRemovalIds());
  const [realtimeUsers, setRealtimeUsers] = useState<RealtimeUserSummary[]>([]);
  const [realtimeStatus, setRealtimeStatus] = useState("initial");
  const [realtimeReady, setRealtimeReady] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusSidebarOpen, setFocusSidebarOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    setFocusSidebarOpen(false);
  }, [activeView]);
  const [storageWarning, setStorageWarning] = useState("");
  const databaseRef = useRef(database);
  const realtimeBaseDatabaseRef = useRef(database);
  const realtimeLastPublishedHashRef = useRef(databaseSyncHash(database));
  const realtimePublishTimerRef = useRef<number | null>(null);
  const liveBackupTimerRef = useRef<number | null>(null);
  const lastLiveBackupHashRef = useRef("");
  const realtimePublisherRef = useRef<RealtimePublisher | null>(null);
  const realtimeResetterRef = useRef<RealtimeDatabaseResetter | null>(null);
  const realtimePresenceUpdaterRef = useRef<RealtimePresenceUpdater | null>(null);
  const realtimeRemoteLoadRef = useRef(false);
  const remoteLoadRef = useRef(false);
  const skipNextLocalDatabaseSaveRef = useRef(false);
  const lastDraftHashRef = useRef("");
  const lastPublishedHashRef = useRef("");
  const lastPublishedDatabaseRef = useRef<LoreDatabase>(createStarterDatabase());
  const lastDraftUpdatedAtRef = useRef("");
  const pendingTeamChangeHashRef = useRef(getFreshPendingTeamChange().hash);
  const spriteSnapshotRepairHashRef = useRef("");
  const syncSettingsSaveTimerRef = useRef<number | null>(null);
  const remoteSettingsLoadedRef = useRef(false);
  const sessionUiStateRef = useRef<AppSessionUiState | null>(null);
  const offlineLoadRef = useRef("");
  const restoredSessionScrollRef = useRef(false);
  const restoredSessionEntryRef = useRef(Boolean(selectedEntry));
  const appSessionReady = appSessionStatus === "ready";
  const currentRole = currentUser?.role || "viewer";
  const freelancerMode = currentRole === "freelancer";
  const canEdit = roleCanEdit(currentRole);
  const canAccessSettings = roleCanAccessSettings(currentRole);
  const canAdministerStory = currentRole === "admin" && !forcedReadOnly;
  const canUseTavernScribe = !freelancerMode && canEdit;
  const canWriteTeamDatabase = LIVE_TEAM_SYNC && canEdit;
  const realtimeActive = Boolean(currentUser && !remoteDisabled && appSessionReady && realtimeReady);
  // Sync readiness must not demote an editor into the Live View UI. Local changes remain
  // queued while cloud/session services reconnect, and the sync controls report that state.
  const readOnly = forcedReadOnly || !canEdit;
  const setDatabase = useCallback((
    nextValue: LoreDatabase | ((current: LoreDatabase) => LoreDatabase),
    options: { source?: "local" | "remote" } = {}
  ) => {
    const previous = databaseRef.current;
    const next = typeof nextValue === "function"
      ? (nextValue as (current: LoreDatabase) => LoreDatabase)(previous)
      : nextValue;

    databaseRef.current = next;
    setLocalDatabase(next);
    if (options.source === "remote") return;
    // Lets the Game Changes prompt notice a linked entry's icon, name or description being saved here.
    announceLocalEntryChanges(previous, next);
    if (canWriteTeamDatabase && currentUser && !remoteDisabled && !readOnly) {
      const pending = savePendingTeamChange(next);
      pendingTeamChangeHashRef.current = pending.hash;
      setTeamSaveSignal((value) => value + 1);
    }
  }, [canWriteTeamDatabase, currentUser?.email, remoteDisabled, readOnly]);
  useEffect(() => {
    databaseRef.current = database;
  }, [database]);

  useEffect(() => {
    if (!currentUser || remoteDisabled) {
      setAppSessionStatus(currentUser ? "ready" : "signedOut");
      return;
    }

    let cancelled = false;
    setAppSessionStatus("checking");

    const restoreSession = async () => {
      const existing = await fetchAppSession();
      if (cancelled) return;
      if (existing.ok && existing.email === currentUser.email.trim().toLowerCase()) {
        setAppSessionStatus("ready");
        return;
      }

      const credential = loadGoogleCredential();
      if (!credential) {
        setAppSessionStatus("needsAuth");
        return;
      }

      const created = await createAppSession(credential);
      if (cancelled) return;
      if (created.ok && created.email === currentUser.email.trim().toLowerCase()) {
        setAppSessionStatus("ready");
        setAppSessionRevision((value) => value + 1);
        return;
      }
      setAppSessionStatus("needsAuth");
    };

    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.email, remoteDisabled]);

  const reconnectGoogleSession = useCallback(async (credential: string) => {
    if (!currentUser) throw new Error("Open your Cookbook account before reconnecting Google.");
    const credentialUser = decodeGoogleCredential(credential);
    if (credentialUser.email !== currentUser.email.trim().toLowerCase()) {
      throw new Error(`Reconnect with ${currentUser.email}, or sign out first to use another account.`);
    }

    saveGoogleCredential(credential);
    const session = await createAppSession(credential);
    if (!session.ok || session.email !== credentialUser.email) {
      throw new Error(session.error || "The secure Cookbook session could not be created.");
    }

    const refreshedUser = {
      ...currentUser,
      name: credentialUser.name || currentUser.name,
      picture: credentialUser.picture || currentUser.picture
    };
    saveGoogleAccount(refreshedUser);
    setCurrentUser(refreshedUser);
    setAppSessionStatus("ready");
    setAppSessionRevision((value) => value + 1);
    setCloudSync((current) => ({
      ...current,
      phase: "loading",
      message: "Google reconnected. Restoring secure team sync..."
    }));
  }, [currentUser]);

  useEffect(() => {
    if (currentUser && cloudSync.phase === "needsAuth") {
      setAppSessionStatus("needsAuth");
    }
  }, [cloudSync.phase, currentUser?.email]);

  useEffect(() => {
    return () => {
      if (realtimePublishTimerRef.current) {
        window.clearTimeout(realtimePublishTimerRef.current);
        realtimePublishTimerRef.current = null;
      }
      if (liveBackupTimerRef.current) {
        window.clearTimeout(liveBackupTimerRef.current);
        liveBackupTimerRef.current = null;
      }
    };
  }, []);

  const scheduleLiveBackup = useCallback((nextHash: string) => {
    if (!LIVE_TEAM_SYNC || !currentUser || remoteDisabled) return;
    if (nextHash === lastLiveBackupHashRef.current) return;
    if (liveBackupTimerRef.current) {
      window.clearTimeout(liveBackupTimerRef.current);
    }

    liveBackupTimerRef.current = window.setTimeout(() => {
      liveBackupTimerRef.current = null;
      const databaseToBackUp = databaseRef.current;
      const backupHash = databaseSyncHash(databaseToBackUp);
      if (backupHash === lastLiveBackupHashRef.current) return;

      void savePublishedDatabase(currentUser.email, databaseToBackUp)
        .then((result) => {
          const envelope = result.envelope;
          if (!result.ok || !envelope?.payload.database) {
            setCloudSync((current) => ({
              ...current,
              message: result.error
                ? `Live editing is working, but the cloud backup failed: ${result.error}`
                : "Live editing is working, but the cloud backup failed.",
              configured: result.configured
            }));
            return;
          }

          const savedDatabase = envelope.payload.database;
          const savedHash = databaseSyncHash(savedDatabase);
          lastLiveBackupHashRef.current = savedHash;
          setPublishedDatabase(savedDatabase);
          setPublishedReady(true);
          lastPublishedDatabaseRef.current = savedDatabase;
          lastPublishedHashRef.current = savedHash;
          savePublishedSyncState(savedDatabase, envelope.updatedAt);
          setCloudSync((current) => ({
            ...current,
            phase: "saved",
            message: "Live team changes shared and backed up.",
            lastSavedAt: envelope.updatedAt,
            configured: true
          }));
        })
        .catch((error) => {
          setCloudSync((current) => ({
            ...current,
            message: error instanceof Error
              ? `Live editing is working, but the cloud backup failed: ${error.message}`
              : "Live editing is working, but the cloud backup failed.",
            configured: true
          }));
        });
    }, LIVE_BACKUP_SAVE_DELAY_MS);
  }, [currentUser?.email, remoteDisabled]);

  useEffect(() => {
    if (!currentUser || remoteDisabled) return;
    if (realtimeStatus === "disconnected" || realtimeStatus.startsWith("failed")) {
      setCloudSync((current) => ({
        ...current,
        phase: "offline",
        message: realtimeStatus.startsWith("failed:")
          ? realtimeStatus.slice("failed:".length)
          : "Realtime collaboration is not connected. Add LIVEBLOCKS_SECRET_KEY in Vercel to enable instant team editing.",
        configured: current.configured
      }));
    }
  }, [currentUser, remoteDisabled, realtimeStatus]);
  const hiddenViewIds = useMemo(
    () => canAccessSettings || !currentUser
      ? []
      : expandHiddenViewIds(getHiddenTabsForAccessUser(appSyncSettings, currentUser.email, currentRole)),
    [appSyncSettings, canAccessSettings, currentRole, currentUser?.email]
  );
  const isViewLocked = useCallback((view: ActiveView) => {
    if (canAccessSettings) return false;
    return view === "settings" || hiddenViewIds.includes(view);
  }, [canAccessSettings, hiddenViewIds]);
  const showLockedViewNotice = useCallback((view: ActiveView, label?: string) => {
    const viewLabel = label || viewLabelForId(view);
    setLockedAccessNotice({
      title: `${viewLabel} is locked`,
      message: `${viewLabel} is still under development and is locked for your current access. You can keep using the cookbook pages your admin has enabled.`
    });
  }, []);
  const ensureViewAccess = useCallback((view: ActiveView, label?: string) => {
    if (!isViewLocked(view)) return true;
    showLockedViewNotice(view, label);
    return false;
  }, [isViewLocked, showLockedViewNotice]);
  const entryViewIsLocked = useCallback((entry: LoreEntry) => isViewLocked(categoryToView(entry.category)), [isViewLocked]);
  const ensureEntryAccess = useCallback((entry: LoreEntry) => {
    const targetView = categoryToView(entry.category);
    if (!isViewLocked(targetView)) return true;
    showLockedViewNotice(targetView, entry.category || viewLabelForId(targetView));
    return false;
  }, [isViewLocked, showLockedViewNotice]);
  const visibleEntries = useMemo(
    () => database.entries.filter((entry) => !entryViewIsLocked(entry)),
    [database.entries, entryViewIsLocked]
  );
  const dashboardDatabase = useMemo(
    () => canAccessSettings
      ? database
      : {
          ...database,
          entries: visibleEntries,
          bestiary: isViewLocked("bestiary") ? [] : database.bestiary
        },
    [canAccessSettings, database, isViewLocked, visibleEntries]
  );
  const storyReferencesLocked = isViewLocked("story");
  const visibleStoryReferences = storyReferencesLocked ? [] : database.storyReferences;
  const explicitRemovalSet = useMemo(() => new Set(explicitRemovalIds), [explicitRemovalIds]);
  const publishChanges = useMemo(
    () => LIVE_TEAM_SYNC
      ? []
      : buildPublishChanges(database, publishedDatabase).filter((change) =>
        change.action !== "removed" || explicitRemovalSet.has(change.id)
      ),
    [database, publishedDatabase, explicitRemovalSet]
  );
  const pendingPublishCount = publishChanges.length;

  useEffect(() => {
    if (!readOnly) {
      if (skipNextLocalDatabaseSaveRef.current) {
        skipNextLocalDatabaseSaveRef.current = false;
        return;
      }
      const result = saveDatabase(database);
      setStorageWarning(result.ok ? "" : result.message || "The app could not save this change.");
    }
  }, [database, readOnly]);

  useEffect(() => {
    if (!currentUser || hostedViewer || readOnly || !publishedReady) return;
    const currentHash = databaseSyncHash(database);
    if (spriteSnapshotRepairHashRef.current === currentHash) return;

    const repaired = hydrateDatabaseSpriteAnimationSnapshots(database);
    spriteSnapshotRepairHashRef.current = currentHash;
    if (!repaired.changed) return;

    const repairedHash = databaseSyncHash(repaired.database);
    spriteSnapshotRepairHashRef.current = repairedHash;
    setCloudSync((current) => ({
      ...current,
      phase: "saving",
      message: "Repairing shared sprite animation data..."
    }));
    setDatabase(repaired.database);
  }, [database, currentUser?.email, hostedViewer, readOnly, publishedReady, setDatabase]);

  useEffect(() => {
    if (!publishedReady) return;
    if (!currentUser || readOnly || remoteDisabled || !appSessionReady || remoteLoadRef.current || realtimeRemoteLoadRef.current) return;
    const pendingDatabase = databaseRef.current;
    const nextHash = databaseSyncHash(pendingDatabase);
    if (nextHash === lastDraftHashRef.current && nextHash !== pendingTeamChangeHashRef.current) return;
    if (LIVE_TEAM_SYNC) {
      const pending = savePendingTeamChange(pendingDatabase);
      pendingTeamChangeHashRef.current = pending.hash;
    }

    setCloudSync((current) => ({
      ...current,
      phase: "saving",
      message: LIVE_TEAM_SYNC ? "Saving live team changes..." : "Autosaving your private draft..."
    }));

    const timer = window.setTimeout(() => {
      const databaseToSave = databaseRef.current;
      const databaseToSaveHash = databaseSyncHash(databaseToSave);
      const save = LIVE_TEAM_SYNC
        ? savePublishedDatabase(currentUser.email, databaseToSave)
        : saveUserDraft(currentUser.email, databaseToSave);

      void save
        .then((result) => {
          if (!result.ok || !result.envelope) {
            setCloudSync({
              phase: isAccessRefreshAuthError(result.error) ? "needsAuth" : "offline",
              message: result.error || "Live sync failed. Local browser save is still active.",
              lastSavedAt: "",
              configured: result.configured
            });
            return;
          }
          const savedDatabase = result.envelope.payload.database;
          const savedHash = databaseSyncHash(savedDatabase);
          if (LIVE_TEAM_SYNC) {
            setPublishedDatabase(savedDatabase);
            setPublishedReady(true);
            lastPublishedDatabaseRef.current = savedDatabase;
            lastPublishedHashRef.current = savedHash;
            savePublishedSyncState(savedDatabase, result.envelope.updatedAt);
            if (pendingTeamChangeHashRef.current === savedHash || pendingTeamChangeHashRef.current === databaseToSaveHash) {
              pendingTeamChangeHashRef.current = "";
              clearPendingTeamChange(databaseToSaveHash);
              clearPendingTeamChange(savedHash);
            }
          }
          lastDraftHashRef.current = savedHash;
          lastDraftUpdatedAtRef.current = result.envelope.updatedAt;
          setCloudSync({
            phase: "saved",
            message: LIVE_TEAM_SYNC ? "Live team changes saved." : "Private draft saved to your account.",
            lastSavedAt: result.envelope.updatedAt,
            configured: true
          });
        })
        .catch((error) => {
          setCloudSync({
            phase: "offline",
            message: error instanceof Error ? error.message : "Live sync failed. Local browser save is still active.",
            lastSavedAt: "",
            configured: true
          });
        });
    }, LIVE_SYNC_AUTOSAVE_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [database, teamSaveSignal, currentUser?.email, readOnly, remoteDisabled, publishedReady, realtimeActive, appSessionReady]);

  useEffect(() => {
    if (!LIVE_TEAM_SYNC) return;
    if (!REALTIME_DATABASE_SYNC) return;
    if (!publishedReady || !realtimeActive) return;
    if (!currentUser || readOnly || remoteDisabled) return;
    if (remoteLoadRef.current || realtimeRemoteLoadRef.current) return;
    const publisher = realtimePublisherRef.current;
    if (!publisher) return;

    const nextHash = databaseSyncHash(database);
    if (nextHash === realtimeLastPublishedHashRef.current) return;
    if (realtimePublishTimerRef.current) {
      window.clearTimeout(realtimePublishTimerRef.current);
    }

    setCloudSync((current) => ({
      ...current,
      phase: "saving",
      message: "Sharing live team changes..."
    }));

    realtimePublishTimerRef.current = window.setTimeout(() => {
      realtimePublishTimerRef.current = null;
      if (remoteLoadRef.current || realtimeRemoteLoadRef.current) return;
      const latestDatabase = databaseRef.current;
      const latestHash = databaseSyncHash(latestDatabase);
      if (latestHash === realtimeLastPublishedHashRef.current) return;

      try {
        publisher(realtimeBaseDatabaseRef.current, latestDatabase);
        realtimeBaseDatabaseRef.current = latestDatabase;
        realtimeLastPublishedHashRef.current = latestHash;
        lastDraftHashRef.current = latestHash;
        setPublishedDatabase(latestDatabase);
        lastPublishedDatabaseRef.current = latestDatabase;
        setCloudSync((current) => ({
          ...current,
          phase: "saved",
          message: "Live team changes shared.",
          lastSavedAt: new Date().toISOString(),
          configured: true
        }));
        scheduleLiveBackup(latestHash);
      } catch (error) {
        setCloudSync((current) => ({
          ...current,
          phase: "offline",
          message: error instanceof Error ? error.message : "Realtime save failed. Local browser save is still active.",
          configured: true
        }));
      }
    }, LIVE_SYNC_AUTOSAVE_DELAY_MS);

    return () => {
      if (realtimePublishTimerRef.current) {
        window.clearTimeout(realtimePublishTimerRef.current);
        realtimePublishTimerRef.current = null;
      }
    };
  }, [database, currentUser?.email, readOnly, remoteDisabled, publishedReady, realtimeActive, scheduleLiveBackup]);

  useEffect(() => {
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    saveExplicitRemovalIds(explicitRemovalIds);
  }, [explicitRemovalIds]);

  useEffect(() => {
    if (LIVE_TEAM_SYNC) return;
    if (!currentUser || readOnly || remoteDisabled) return;
    const interval = window.setInterval(() => {
      void fetchUserDraft(currentUser.email)
        .then((result) => {
          if (!result.ok || !result.envelope?.payload.database) return;
          const remoteUpdatedAt = result.envelope.updatedAt;
          if (!remoteUpdatedAt || remoteUpdatedAt <= lastDraftUpdatedAtRef.current) return;
          const remoteHash = databaseSyncHash(result.envelope.payload.database);
          const publishedState = loadPublishedSyncState();
          if (remoteHash === lastPublishedHashRef.current || remoteHash === publishedState.hash) return;
          const localHash = databaseSyncHash(database);
          if (localHash !== lastDraftHashRef.current) {
            setCloudSync((current) => ({
              ...current,
              message: "A newer account draft exists on another device. Push or reload when you finish this edit."
            }));
            return;
          }

          remoteLoadRef.current = true;
          setDatabase(result.envelope.payload.database, { source: "remote" });
          saveDatabase(result.envelope.payload.database);
          window.setTimeout(() => {
            remoteLoadRef.current = false;
          }, 0);
          lastDraftHashRef.current = remoteHash;
          lastDraftUpdatedAtRef.current = remoteUpdatedAt;
          setCloudSync({
            phase: "saved",
            message: "Loaded newer account draft from another device.",
            lastSavedAt: remoteUpdatedAt,
            configured: true
          });
        })
        .catch(() => {});
    }, 30_000);

    return () => window.clearInterval(interval);
  }, [currentUser?.email, database, readOnly, remoteDisabled]);

  useEffect(() => {
    if (!publishedReady) return;
    if (!currentUser || remoteDisabled) return;
    const interval = window.setInterval(() => {
      void fetchPublishedDatabase()
        .then((result) => {
          if (!result.ok || !result.envelope?.payload.database) return;
          const remotePublished = result.envelope.payload.database;
          const remotePublishedHash = databaseSyncHash(remotePublished);
          if (remotePublishedHash === lastPublishedHashRef.current) return;

          if (LIVE_TEAM_SYNC) {
            const localHash = databaseSyncHash(databaseRef.current);
            const pendingTeamChange = getFreshPendingTeamChange();
            if (pendingTeamChangeHashRef.current && pendingTeamChangeHashRef.current !== pendingTeamChange.hash) {
              pendingTeamChangeHashRef.current = "";
            }
            const pendingHash = pendingTeamChange.hash;
            if (pendingHash && localHash === pendingHash) {
              setCloudSync((current) => ({
                ...current,
                message: "Saving your latest edit before loading team changes."
              }));
              return;
            }
            if (lastDraftUpdatedAtRef.current && !isSyncDateAfter(result.envelope.updatedAt, lastDraftUpdatedAtRef.current)) {
              return;
            }
            if (!readOnly && pendingHash && localHash !== lastDraftHashRef.current) {
              setCloudSync((current) => ({
                ...current,
                message: "New live team changes are waiting while your current edit saves."
              }));
              return;
            }

            remoteLoadRef.current = true;
            setDatabase(remotePublished, { source: "remote" });
            saveDatabase(remotePublished);
            window.setTimeout(() => {
              remoteLoadRef.current = false;
            }, 0);
            setPublishedDatabase(remotePublished);
            setPublishedReady(true);
            lastPublishedHashRef.current = remotePublishedHash;
            lastPublishedDatabaseRef.current = remotePublished;
            lastDraftHashRef.current = remotePublishedHash;
            lastDraftUpdatedAtRef.current = result.envelope.updatedAt;
            savePublishedSyncState(remotePublished, result.envelope.updatedAt);
            setCloudSync({
              phase: "saved",
              message: "Loaded live team changes.",
              lastSavedAt: result.envelope.updatedAt,
              configured: true
            });
            return;
          }

          const previousPublishedDatabase = lastPublishedDatabaseRef.current;
          const merge = readOnly
            ? { database: remotePublished, conflicts: [], appliedCount: 0, changed: true }
            : mergeIncomingTeamDatabase(databaseRef.current, previousPublishedDatabase, remotePublished, explicitRemovalSet);
          const mergedHash = databaseSyncHash(merge.database);
          setPublishedDatabase(remotePublished);
          setPublishedReady(true);
          lastPublishedHashRef.current = remotePublishedHash;
          lastPublishedDatabaseRef.current = remotePublished;

          remoteLoadRef.current = true;
          setDatabase(merge.database, { source: "remote" });
          saveDatabase(merge.database);
          window.setTimeout(() => {
            remoteLoadRef.current = false;
          }, 0);
          savePublishedSyncState(remotePublished, result.envelope.updatedAt);
          lastDraftHashRef.current = mergedHash;
          lastDraftUpdatedAtRef.current = latestSyncDate(lastDraftUpdatedAtRef.current, result.envelope.updatedAt);
          if (merge.conflicts.length) {
            setSyncConflictReview({
              conflicts: merge.conflicts,
              teamDatabase: remotePublished,
              teamUpdatedAt: result.envelope.updatedAt
            });
          }
          setCloudSync({
            phase: "saved",
            message: merge.conflicts.length
              ? `Loaded team changes, but ${merge.conflicts.length} overlap ${merge.conflicts.length === 1 ? "needs" : "need"} your choice.`
              : merge.appliedCount
                ? `Loaded ${merge.appliedCount} latest team ${merge.appliedCount === 1 ? "change" : "changes"}.`
                : "Loaded the latest team version.",
            lastSavedAt: result.envelope.updatedAt,
            configured: true
          });
          if (!LIVE_TEAM_SYNC && !readOnly && currentUser) {
            void saveUserDraft(currentUser.email, merge.database)
              .then((draftResult) => {
                if (!draftResult.ok || !draftResult.envelope?.payload.database) return;
                lastDraftHashRef.current = databaseSyncHash(draftResult.envelope.payload.database);
                lastDraftUpdatedAtRef.current = latestSyncDate(lastDraftUpdatedAtRef.current, draftResult.envelope.updatedAt);
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    }, LIVE_TEAM_SYNC ? LIVE_SYNC_POLL_MS : 15_000);

    return () => window.clearInterval(interval);
  }, [currentUser?.email, database, readOnly, remoteDisabled, explicitRemovalSet, publishedReady, realtimeActive, canAccessSettings]);

  useEffect(() => {
    saveAssignments(assignments);
  }, [assignments]);

  useEffect(() => {
    saveTeamMembers(teamMembers);
  }, [teamMembers]);

  useEffect(() => {
    saveUserProfiles(userProfiles);
  }, [userProfiles]);

  useEffect(() => {
    saveQuestCategories(questCategories);
  }, [questCategories]);

  useEffect(() => {
    const sharedAssignments = assignmentBundleFromDatabase(database);
    const localAssignments = { assignments, teamMembers, userProfiles, questCategories };
    if (assignmentBundleHash(sharedAssignments) === assignmentBundleHash(localAssignments)) return;

    if (
      currentUser?.role === "admin" &&
      canWriteTeamDatabase &&
      !readOnly &&
      !sharedAssignments.assignments.length &&
      localAssignments.assignments.length
    ) {
      setDatabase((current) => ({
        ...current,
        ...localAssignments
      }));
      return;
    }

    setAssignmentsState(sharedAssignments.assignments);
    setTeamMembersState(sharedAssignments.teamMembers);
    setUserProfilesState(sharedAssignments.userProfiles);
    setQuestCategoriesState(sharedAssignments.questCategories);
  }, [
    database.assignments,
    database.teamMembers,
    database.userProfiles,
    database.questCategories,
    currentUser?.role,
    canWriteTeamDatabase,
    readOnly,
    setDatabase
  ]);

  const saveAssignmentBundleToDatabase = useCallback((patch: Partial<AssignmentSyncBundle>) => {
    if (readOnly) return;
    setDatabase((current) => ({
      ...current,
      assignments,
      teamMembers,
      userProfiles,
      questCategories,
      ...patch
    }));
  }, [assignments, teamMembers, userProfiles, questCategories, readOnly, setDatabase]);

  const setAssignments = useCallback((next: AssignmentRecord[]) => {
    saveAssignments(next);
    setAssignmentsState(next);
    saveAssignmentBundleToDatabase({ assignments: next });
  }, [saveAssignmentBundleToDatabase]);

  const setTeamMembers = useCallback((next: TeamMember[]) => {
    saveTeamMembers(next);
    setTeamMembersState(next);
    saveAssignmentBundleToDatabase({ teamMembers: next });
  }, [saveAssignmentBundleToDatabase]);

  const setUserProfiles = useCallback((next: UserProfile[]) => {
    saveUserProfiles(next);
    setUserProfilesState(next);
    saveAssignmentBundleToDatabase({ userProfiles: next });
  }, [saveAssignmentBundleToDatabase]);

  const setQuestCategories = useCallback((next: QuestCategory[]) => {
    saveQuestCategories(next);
    setQuestCategoriesState(next);
    saveAssignmentBundleToDatabase({ questCategories: next });
  }, [saveAssignmentBundleToDatabase]);

  useEffect(() => {
    const syncedTeamMembers = syncTeamMembersWithAccessUsers(teamMembers, appSyncSettings.accessUsers, userProfiles);
    if (JSON.stringify(syncedTeamMembers) === JSON.stringify(teamMembers)) return;
    saveTeamMembers(syncedTeamMembers);
    setTeamMembersState(syncedTeamMembers);
    saveAssignmentBundleToDatabase({ teamMembers: syncedTeamMembers });
  }, [appSyncSettings.accessUsers, saveAssignmentBundleToDatabase, teamMembers, userProfiles]);

  useEffect(() => {
    saveAppSyncSettings(appSyncSettings);
    if (!currentUser || !canAccessSettings || remoteDisabled) return;
    if (!remoteSettingsLoadedRef.current) return;
    if (syncSettingsSaveTimerRef.current) window.clearTimeout(syncSettingsSaveTimerRef.current);
    syncSettingsSaveTimerRef.current = window.setTimeout(() => {
      void saveRemoteAppSettings(currentUser.email, appSyncSettings).catch(() => {});
    }, 2500);

    return () => {
      if (syncSettingsSaveTimerRef.current) {
        window.clearTimeout(syncSettingsSaveTimerRef.current);
        syncSettingsSaveTimerRef.current = null;
      }
    };
  }, [appSyncSettings, currentUser?.email, canAccessSettings, remoteDisabled]);

  useEffect(() => {
    if (!currentUser) {
      document.title = "STL Productionz";
      return;
    }
    document.title = readOnly ? "The Tavern Cook Book - Live View" : "The Tavern Cook Book";
  }, [currentUser, readOnly]);

  useEffect(() => {
    if (hostedViewer) return;
    return listenForLauncherSession((launcherUser) => {
      setCurrentUser((current) => {
        if (
          current?.email === launcherUser.email &&
          current?.role === launcherUser.role &&
          current?.name === launcherUser.name
        ) {
          return current;
        }
        return launcherUser;
      });
    });
  }, [hostedViewer]);

  useEffect(() => {
    if (!currentUser || hostedViewer || !appSessionReady) return;
    return listenForLauncherProgressRequests(() => buildWorkshopProgress(database, currentUser));
  }, [currentUser, database, hostedViewer]);

  useEffect(() => {
    if (!currentUser || hostedViewer) return;
    let cancelled = false;
    const localDatabase = initialLocalDatabaseRef.current || database;

    if (workshopOffline) {
      // Offline Preview: the last team snapshot Launch Live Cookbook cached, or local data. Never the team database.
      // Runs once per page load and preview account, so session updates cannot replay it against a stale baseline.
      if (offlineLoadRef.current === currentUser.email) return;
      offlineLoadRef.current = currentUser.email;
      const loadOfflineState = async () => {
        const snapshot = await loadWorkshopSnapshot();
        const snapshotDatabase = snapshot ? migrateDatabase(snapshot.database) : null;
        const base = loadOfflineBase();
        const choice = chooseOfflineDatabase({
          snapshotSavedAt: snapshot?.savedAt || null,
          localHash: databaseSyncHash(localDatabase),
          base
        });
        const chosenDatabase = choice === "snapshot" && snapshotDatabase ? snapshotDatabase : localDatabase;
        if (snapshot?.settings && choice === "snapshot") {
          try {
            const snapshotSettings = normalizeAppSyncSettings(snapshot.settings);
            saveAppSyncSettings(snapshotSettings);
            setAppSyncSettings(snapshotSettings);
          } catch {
            // Settings are optional for layout inspection; the cached database still loads.
          }
        }
        if (choice === "snapshot" || !base) {
          saveOfflineBase({ savedAt: choice === "snapshot" && snapshot ? snapshot.savedAt : "local", hash: databaseSyncHash(chosenDatabase) });
        }
        remoteLoadRef.current = true;
        setDatabase(chosenDatabase, { source: "remote" });
        saveDatabase(chosenDatabase);
        window.setTimeout(() => {
          remoteLoadRef.current = false;
        }, 0);
        const snapshotTime = snapshot?.teamUpdatedAt || snapshot?.savedAt || "";
        setCloudSync({
          phase: "offline",
          message: choice === "snapshot"
            ? `Workshop Offline Preview: showing the team snapshot cached ${snapshotTime ? new Date(snapshotTime).toLocaleString() : "earlier"}. Nothing here is saved to the team.`
            : choice === "local-drafts"
              ? "Workshop Offline Preview: kept your local offline drafts. A newer team snapshot is cached; use Reset offline data in Workshop to load it."
              : snapshot
                ? "Workshop Offline Preview: showing local offline data. Nothing here is saved to the team."
                : "Workshop Offline Preview: showing starter data. Launch Live Cookbook once while online to cache a team snapshot.",
          lastSavedAt: "",
          configured: false
        });
      };
      void loadOfflineState();
      return;
    }

    const loadRemoteState = async () => {
      setPublishedReady(false);
      setCloudSync((current) => ({
        ...current,
        phase: "loading",
        message: "Checking cloud sync...",
        configured: current.configured
      }));

      const health = await fetchCloudHealth();
      if (cancelled) return;
      if (!health.configured) {
        setCloudSync({
          phase: "offline",
          message: health.error || "Cloud sync needs Supabase credentials in Vercel.",
          lastSavedAt: "",
          configured: false
        });
        setPublishedReady(false);
        return;
      }

      const [settingsResult, publishedResult, draftResult] = await Promise.all([
        fetchRemoteAppSettings(),
        fetchPublishedDatabase(),
        !LIVE_TEAM_SYNC && canEdit ? fetchUserDraft(currentUser.email) : Promise.resolve(null)
      ]);
      if (cancelled) return;

      let effectiveCurrentUser = currentUser;
      let effectiveCanEdit = canEdit;
      const settingsAuthPaused = !settingsResult.ok && isAccessRefreshAuthError(settingsResult.error);
      if (settingsResult.ok && settingsResult.envelope?.payload) {
        const remoteSettings = normalizeAppSyncSettings(settingsResult.envelope.payload);
        remoteSettingsLoadedRef.current = true;
        saveAppSyncSettings(remoteSettings);
        saveAccessUsers(remoteSettings.accessUsers);
        setAppSyncSettings(remoteSettings);
        const currentEmail = currentUser.email.trim().toLowerCase();
        const access = remoteSettings.accessUsers.find((user) => user.email === currentEmail);
        if (access) {
          effectiveCurrentUser = { ...currentUser, role: access.role };
          effectiveCanEdit = roleCanEdit(access.role);
          if (access.role !== currentUser.role) {
            saveGoogleAccount(effectiveCurrentUser);
            setCurrentUser(effectiveCurrentUser);
          }
        } else {
          void endAppSession();
          clearGoogleAccount();
          setCurrentUser(null);
          setPublishedReady(false);
          setCloudSync({
            phase: "offline",
            message: "Your Tavern Cook Book access was removed by an admin.",
            lastSavedAt: "",
            configured: true
          });
          return;
        }
      } else if (settingsResult.ok) {
        remoteSettingsLoadedRef.current = true;
      }

      const fetchedPublished = publishedResult.ok && publishedResult.envelope?.payload.database
        ? publishedResult.envelope.payload.database
        : createStarterDatabase();
      const publishedEnvelope = publishedResult.ok ? publishedResult.envelope : null;
      const remotePublished = publishedEnvelope ? fetchedPublished : localDatabase;
      const draftEnvelope = !LIVE_TEAM_SYNC && canEdit && draftResult?.ok ? draftResult.envelope : null;
      const remotePublishedHash = databaseSyncHash(remotePublished);
      const teamWriter = LIVE_TEAM_SYNC && effectiveCanEdit;
      const localDatabaseHash = databaseSyncHash(localDatabase);
      const pendingTeamChange = getFreshPendingTeamChange();
      const shouldRestorePendingTeamChange = Boolean(
        teamWriter &&
        publishedEnvelope &&
        pendingTeamChange.hash &&
        pendingTeamChange.hash === localDatabaseHash &&
        pendingTeamChange.hash !== remotePublishedHash &&
        isSyncDateAfter(pendingTeamChange.updatedAt, publishedEnvelope.updatedAt)
      );

      if (teamWriter && !shouldRestorePendingTeamChange) {
        pendingTeamChangeHashRef.current = "";
        clearPendingTeamChange();
      } else if (shouldRestorePendingTeamChange) {
        pendingTeamChangeHashRef.current = "";
      }
      setPublishedDatabase(remotePublished);
      setPublishedReady(true);
      lastPublishedHashRef.current = remotePublishedHash;
      lastPublishedDatabaseRef.current = remotePublished;
      if (publishedEnvelope) {
        savePublishedSyncState(remotePublished, publishedEnvelope.updatedAt);
      }

      const draftDatabase = draftEnvelope?.payload.database || null;
      const draftHash = draftDatabase ? databaseSyncHash(draftDatabase) : "";
      const mergedDraft = draftDatabase && publishedEnvelope
        ? mergeDraftOntoPublished(draftDatabase, remotePublished, explicitRemovalSet)
        : null;
      const chosenDatabase = teamWriter
        ? (shouldRestorePendingTeamChange ? localDatabase : publishedEnvelope ? remotePublished : localDatabase)
        : mergedDraft?.database || draftDatabase || (publishedEnvelope ? remotePublished : localDatabase);
      const chosenHash = databaseSyncHash(chosenDatabase);

      remoteLoadRef.current = true;
      setDatabase(chosenDatabase, { source: "remote" });
      saveDatabase(chosenDatabase);
      window.setTimeout(() => {
        remoteLoadRef.current = false;
      }, 0);

      lastDraftHashRef.current = chosenHash;
      lastDraftUpdatedAtRef.current = teamWriter
        ? shouldRestorePendingTeamChange
          ? pendingTeamChange.updatedAt
          : publishedEnvelope?.updatedAt || ""
        : latestSyncDate(publishedEnvelope?.updatedAt || "", draftEnvelope?.updatedAt || "");
      setCloudSync({
        phase: settingsAuthPaused
          ? "needsAuth"
          : shouldRestorePendingTeamChange
            ? "saving"
            : publishedEnvelope || draftEnvelope
              ? "saved"
              : "idle",
        message: settingsAuthPaused
          ? "Your cookbook session is still active. Google verification is temporarily paused, so protected cloud saves will resume after Google reconnects."
          : teamWriter
          ? shouldRestorePendingTeamChange
            ? "Restored this teammate's unsaved edit and is saving it for everyone..."
            : publishedEnvelope
            ? `Loaded shared team cookbook saved ${new Date(publishedEnvelope.updatedAt).toLocaleString()}.`
            : "Live sync is ready. Your next edit will save for everyone."
          : mergedDraft?.privateCount
          ? `Loaded the latest team version and kept ${mergedDraft.privateCount} private ${mergedDraft.privateCount === 1 ? "change" : "changes"}.`
          : publishedEnvelope
            ? `Loaded latest team version saved ${new Date(publishedEnvelope.updatedAt).toLocaleString()}.`
            : draftEnvelope
              ? `Loaded private draft saved ${new Date(draftEnvelope.updatedAt).toLocaleString()}.`
              : "Cloud sync is ready. Your next edit will autosave.",
        lastSavedAt: teamWriter
          ? shouldRestorePendingTeamChange
            ? pendingTeamChange.updatedAt
            : publishedEnvelope?.updatedAt || ""
          : latestSyncDate(publishedEnvelope?.updatedAt || "", draftEnvelope?.updatedAt || ""),
        configured: true
      });
      if (shouldRestorePendingTeamChange) {
        void savePublishedDatabase(effectiveCurrentUser.email, chosenDatabase)
          .then((saveResult) => {
            if (!saveResult.ok || !saveResult.envelope?.payload.database) {
              setCloudSync({
                phase: isAccessRefreshAuthError(saveResult.error) ? "needsAuth" : "offline",
                message: saveResult.error || "Restored the local edit, but team save failed. Try the Live Sync button before refreshing.",
                lastSavedAt: pendingTeamChange.updatedAt,
                configured: saveResult.configured
              });
              return;
            }

            const savedDatabase = saveResult.envelope.payload.database;
            const savedHash = databaseSyncHash(savedDatabase);
            remoteLoadRef.current = true;
            setDatabase(savedDatabase, { source: "remote" });
            saveDatabase(savedDatabase);
            window.setTimeout(() => {
              remoteLoadRef.current = false;
            }, 0);
            setPublishedDatabase(savedDatabase);
            lastPublishedDatabaseRef.current = savedDatabase;
            lastPublishedHashRef.current = savedHash;
            lastDraftHashRef.current = savedHash;
            lastDraftUpdatedAtRef.current = saveResult.envelope.updatedAt;
            pendingTeamChangeHashRef.current = "";
            clearPendingTeamChange(localDatabaseHash);
            clearPendingTeamChange(savedHash);
            savePublishedSyncState(savedDatabase, saveResult.envelope.updatedAt);
            setCloudSync({
              phase: "saved",
              message: "Recovered teammate edit and saved it for everyone.",
              lastSavedAt: saveResult.envelope.updatedAt,
              configured: true
            });
          })
          .catch((error) => {
            setCloudSync({
              phase: "offline",
              message: error instanceof Error
                ? `Restored the local edit, but team save failed: ${error.message}`
                : "Restored the local edit, but team save failed. Try the Live Sync button before refreshing.",
              lastSavedAt: pendingTeamChange.updatedAt,
              configured: true
            });
          });
      }
      if (!LIVE_TEAM_SYNC && effectiveCanEdit && draftDatabase && chosenHash !== draftHash) {
        void saveUserDraft(effectiveCurrentUser.email, chosenDatabase)
          .then((draftResult) => {
            if (!draftResult.ok || !draftResult.envelope?.payload.database) return;
            lastDraftHashRef.current = databaseSyncHash(draftResult.envelope.payload.database);
            lastDraftUpdatedAtRef.current = latestSyncDate(lastDraftUpdatedAtRef.current, draftResult.envelope.updatedAt);
          })
          .catch(() => {});
      }
    };

    loadRemoteState().catch((error) => {
      if (cancelled) return;
      setPublishedReady(false);
      setCloudSync({
        phase: "offline",
        message: error instanceof Error ? error.message : "Cloud sync could not load.",
        lastSavedAt: "",
        configured: true
      });
    });

    return () => {
      cancelled = true;
    };
  }, [currentUser?.email, currentUser?.role, hostedViewer, workshopOffline, explicitRemovalSet, appSessionReady, appSessionRevision]);

  // Launch Live Cookbook caches the latest published team copy for later offline inspection in Workshop.
  useEffect(() => {
    if (workshopMode !== "live" || !currentUser || !publishedReady || !appSessionReady) return;
    const timer = window.setTimeout(() => {
      void cacheWorkshopSnapshot({
        teamUpdatedAt: loadPublishedSyncState().updatedAt,
        database: sanitizeDatabaseForPersistence(publishedDatabase),
        settings: {
          ...appSyncSettings,
          driveSettings: { ...appSyncSettings.driveSettings, googleApiKey: "" }
        }
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [publishedDatabase, publishedReady, appSyncSettings, currentUser?.email, appSessionReady]);

  useEffect(() => {
    if (!readOnly || (!artVaultDashboardOpen && activeView !== "artVault")) return;
    setArtVaultDashboardOpen(false);
    setArtBinderFilter(null);
    if (activeView === "artVault") setActiveView("dashboard");
  }, [readOnly, artVaultDashboardOpen, activeView]);

  useEffect(() => {
    if (!isViewLocked(activeView)) return;
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setArtBinderOpen(false);
    setArtBinderFilter(null);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setWorldBuildingFocus(null);
    setActiveView("dashboard");
  }, [activeView, isViewLocked]);

  useEffect(() => {
    if (!freelancerMode) return;
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setAssignMode(false);
    setFocusedAssignment(null);
    if (activeView !== "dashboard" && activeView !== "artVault" && isViewLocked(activeView)) {
      setActiveView("dashboard");
    }
    if (selectedEntry && entryViewIsLocked(selectedEntry)) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
    }
    if (selectedBestiaryCreatureId && isViewLocked("bestiary")) {
      setSelectedBestiaryCreatureId("");
    }
    if (worldBuildingFocus && isViewLocked("world")) {
      setWorldBuildingFocus(null);
    }
  }, [activeView, entryViewIsLocked, freelancerMode, isViewLocked, selectedBestiaryCreatureId, selectedEntry, worldBuildingFocus]);

  useEffect(() => {
    if (!hostedViewer) return;

    fetch("./lore-data.json", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("No hosted lore data found.");
        return response.json();
      })
      .then((payload) => setDatabase(migrateDatabase(payload), { source: "remote" }))
      .catch(() => setDatabase(createStarterDatabase(), { source: "remote" }));
  }, [hostedViewer]);

  useEffect(() => {
    if (!selectedEntry) return;
    const latest = database.entries.find((entry) => entry.id === selectedEntry.id);
    if (!latest || entryViewIsLocked(latest)) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      return;
    }
    setSelectedEntry(latest);
  }, [database.entries, entryViewIsLocked, selectedEntry]);

  useEffect(() => {
    if (hostedViewer) return;
    const handleStorage = (event: StorageEvent) => {
      if (!currentUser && event.key === DATABASE_KEY) {
        setDatabase(loadDatabase(), { source: "remote" });
      }
      if (event.key === THEME_KEY) {
        setTheme(loadTheme());
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [currentUser, hostedViewer, setDatabase]);

  const handleRealtimeDatabase = useCallback((nextDatabase: LoreDatabase) => {
    if (!REALTIME_DATABASE_SYNC) return;
    const nextHash = databaseSyncHash(nextDatabase);
    const currentHash = databaseSyncHash(databaseRef.current);
    realtimeBaseDatabaseRef.current = nextDatabase;
    realtimeLastPublishedHashRef.current = nextHash;
    lastDraftHashRef.current = nextHash;
    lastPublishedDatabaseRef.current = nextDatabase;
    setPublishedDatabase(nextDatabase);

    if (nextHash === currentHash) return;

    realtimeRemoteLoadRef.current = true;
    remoteLoadRef.current = true;
    setDatabase(nextDatabase, { source: "remote" });
    const result = saveDatabase(nextDatabase);
    setStorageWarning(result.ok ? "" : result.message || "The app could not save the live team change locally.");
    window.setTimeout(() => {
      realtimeRemoteLoadRef.current = false;
      remoteLoadRef.current = false;
    }, 0);
    setCloudSync((current) => ({
      ...current,
      phase: "saved",
      message: "Live team change received.",
      lastSavedAt: new Date().toISOString(),
      configured: true
    }));
  }, [setDatabase]);

  const handleRealtimePublisherReady = useCallback((publisher: RealtimePublisher | null) => {
    realtimePublisherRef.current = publisher;
    setRealtimeReady(Boolean(publisher));
    if (publisher) {
      realtimeBaseDatabaseRef.current = databaseRef.current;
      realtimeLastPublishedHashRef.current = databaseSyncHash(databaseRef.current);
    }
    setCloudSync((current) => ({
      ...current,
      phase: publisher ? "saved" : current.phase,
      message: publisher ? "Team presence is live. Edits save through shared cloud sync." : current.message,
      configured: current.configured
    }));
  }, []);

  const handleRealtimeResetterReady = useCallback((resetter: RealtimeDatabaseResetter | null) => {
    realtimeResetterRef.current = resetter;
  }, []);

  useEffect(() => {
    if (publishedReady) return;
    setRealtimeReady(false);
    setRealtimeUsers([]);
  }, [publishedReady]);

  const handleRealtimePresenceUpdaterReady = useCallback((updater: RealtimePresenceUpdater | null) => {
    realtimePresenceUpdaterRef.current = updater;
  }, []);

  const setRealtimeHoverTarget = useCallback((target: RealtimeTarget | null) => {
    realtimePresenceUpdaterRef.current?.({ hovering: target });
  }, []);

  const usersHoveringTarget = useCallback((target: RealtimeTarget) => {
    const key = realtimeTargetKey(target);
    return realtimeUsers.filter((user) => user.hovering && realtimeTargetKey(user.hovering) === key);
  }, [realtimeUsers]);

  const realtimeContextValue = useMemo(() => ({
    enabled: realtimeReady,
    users: realtimeUsers,
    setHoverTarget: setRealtimeHoverTarget,
    usersHoveringTarget
  }), [realtimeReady, realtimeUsers, setRealtimeHoverTarget, usersHoveringTarget]);

  const activeConfig = allViews.find((view) => view.id === activeView) || mainNavigation[0];
  const selectedCharacterEntry = selectedEntry && isCharacterEntry(selectedEntry) ? selectedEntry : null;

  const captureDetailReturnTarget = (): DetailReturnTarget => ({
    activeView,
    selectedEntryId: selectedEntry?.id || null,
    selectedBestiaryCreatureId,
    selectedReferenceKeyword,
    favoritesOpen,
    artVaultDashboardOpen,
    artBinderOpen,
    artBinderFilter,
    questDashboardOpen,
    profileOpen,
    scrollY: window.scrollY
  });

  const results = useMemo(
    () => searchEntries(visibleEntries, committedSearch),
    [visibleEntries, committedSearch]
  );

  const loreKeywords = useMemo(
    () => buildLoreKeywords(visibleEntries),
    [visibleEntries]
  );

  const viewEntries = useMemo(
    () => selectEntriesForView(visibleEntries, activeView),
    [visibleEntries, activeView]
  );

  const artVaultProgress = useMemo(
    () => buildArtVaultDashboardStats(database),
    [database]
  );
  const currentTeamMember = currentUser ? getTeamMemberForGoogleUser(currentUser, teamMembers) : null;
  const currentQuestCount = currentUser && currentTeamMember
    ? getAssignmentsForUser(assignments, currentTeamMember.id, currentUser.email).filter((assignment) => assignment.status !== "done").length
    : 0;

  useEffect(() => {
    if (artVaultDashboardOpen || !artBinderOpen) return;
    setArtBinderOpen(false);
  }, [artVaultDashboardOpen, artBinderOpen]);

  useEffect(() => {
    if (restoredSessionEntryRef.current || !initialSessionUi?.selectedEntryId || selectedEntry) return;
    const restoredEntry = database.entries.find((entry) => entry.id === initialSessionUi.selectedEntryId);
    if (!restoredEntry) return;
    if (entryViewIsLocked(restoredEntry)) return;
    restoredSessionEntryRef.current = true;
    setSelectedEntry(restoredEntry);
  }, [database.entries, entryViewIsLocked, initialSessionUi?.selectedEntryId, selectedEntry]);

  useEffect(() => {
    if (hostedViewer || !currentUser) return;
    const sessionState: AppSessionUiState = {
      activeView,
      selectedEntryId: selectedEntry?.id || null,
      selectedBestiaryCreatureId,
      selectedReferenceKeyword,
      searchQuery,
      committedSearch,
      artVaultDashboardOpen,
      artBinderOpen,
      artBinderFilter,
      artBinderSessionState,
      favoritesOpen,
      questDashboardOpen,
      profileOpen,
      worldBuildingFocus: worldBuildingFocus
        ? { category: worldBuildingFocus.category, entryId: worldBuildingFocus.entryId }
        : null,
      scrollY: !restoredSessionScrollRef.current && initialSessionUi?.scrollY
        ? initialSessionUi.scrollY
        : window.scrollY
    };
    sessionUiStateRef.current = sessionState;
    saveAppSessionUiState(sessionState);
  }, [
    hostedViewer,
    currentUser,
    activeView,
    selectedEntry?.id,
    selectedBestiaryCreatureId,
    selectedReferenceKeyword,
    searchQuery,
    committedSearch,
    artVaultDashboardOpen,
    artBinderOpen,
    artBinderFilter,
    artBinderSessionState,
    favoritesOpen,
    questDashboardOpen,
    profileOpen,
    worldBuildingFocus
  ]);

  useEffect(() => {
    if (hostedViewer) return;
    let scrollFrame = 0;
    const pendingInitialScrollY = initialSessionUi?.scrollY || 0;
    const saveCurrentScroll = () => {
      if (!sessionUiStateRef.current) return;
      if (pendingInitialScrollY > 0 && !restoredSessionScrollRef.current) return;
      sessionUiStateRef.current = {
        ...sessionUiStateRef.current,
        scrollY: window.scrollY
      };
      saveAppSessionUiState(sessionUiStateRef.current);
    };
    const handleScroll = () => {
      if (scrollFrame) return;
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        saveCurrentScroll();
      });
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("beforeunload", saveCurrentScroll);
    return () => {
      if (scrollFrame) window.cancelAnimationFrame(scrollFrame);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("beforeunload", saveCurrentScroll);
    };
  }, [hostedViewer, initialSessionUi?.scrollY]);

  useEffect(() => {
    const targetScrollY = initialSessionUi?.scrollY || 0;
    if (restoredSessionScrollRef.current || !currentUser || targetScrollY <= 0) return;
    let cancelled = false;
    let attempts = 0;
    let restoreTimer = 0;
    const restoreScroll = () => {
      if (cancelled || restoredSessionScrollRef.current) return;
      attempts += 1;
      const documentHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );
      const maxScrollY = Math.max(0, documentHeight - window.innerHeight);
      const reachableScrollY = Math.min(targetScrollY, maxScrollY);
      window.scrollTo({ top: reachableScrollY, behavior: "auto" });
      const restoredCloseEnough = Math.abs(window.scrollY - reachableScrollY) <= 8;
      const contentCanReachTarget = maxScrollY >= targetScrollY - 8;
      if (restoredCloseEnough && (contentCanReachTarget || attempts >= 40)) {
        restoredSessionScrollRef.current = true;
        return;
      }
      if (attempts < 40) {
        restoreTimer = window.setTimeout(restoreScroll, 175);
        return;
      }
      restoredSessionScrollRef.current = true;
    };
    restoreTimer = window.setTimeout(restoreScroll, 75);
    return () => {
      cancelled = true;
      if (restoreTimer) window.clearTimeout(restoreTimer);
    };
  }, [currentUser, initialSessionUi?.scrollY, publishedReady, activeView, artVaultDashboardOpen, artBinderOpen, selectedEntry?.id]);

  const updateDatabase = (next: LoreDatabase) => {
    if (readOnly) return;
    setDatabase(next);
  };

  const useTeamBaselineHere = () => {
    setAdminBaselineReview(null);
    if (databaseRef.current) {
      initialLocalDatabaseRef.current = databaseRef.current;
    }
    const result = saveDatabase(databaseRef.current);
    setStorageWarning(result.ok ? "" : result.message || "The app could not save the team baseline locally.");
  };

  const centralizeAdminBaseline = async () => {
    if (!currentUser || currentUser.role !== "admin" || !adminBaselineReview) return;
    setAdminBaselineSaving(true);
    setCloudSync((current) => ({
      ...current,
      phase: "publishing",
      message: "Setting this admin copy as the team baseline..."
    }));

    try {
      const result = await savePublishedDatabase(currentUser.email, adminBaselineReview.localDatabase);
      if (!result.ok || !result.envelope?.payload.database) {
        setCloudSync({
          phase: "offline",
          message: result.error || "Could not set the admin copy as the team baseline.",
          lastSavedAt: cloudSync.lastSavedAt,
          configured: result.configured
        });
        return;
      }

      const nextDatabase = result.envelope.payload.database;
      const nextHash = databaseSyncHash(nextDatabase);
      initialLocalDatabaseRef.current = nextDatabase;
      remoteLoadRef.current = true;
      setDatabase(nextDatabase, { source: "remote" });
      saveDatabase(nextDatabase);
      window.setTimeout(() => {
        remoteLoadRef.current = false;
      }, 0);
      realtimeResetterRef.current?.(nextDatabase);
      setPublishedDatabase(nextDatabase);
      setPublishedReady(true);
      lastPublishedDatabaseRef.current = nextDatabase;
      lastPublishedHashRef.current = nextHash;
      lastDraftHashRef.current = nextHash;
      lastDraftUpdatedAtRef.current = result.envelope.updatedAt;
      realtimeBaseDatabaseRef.current = nextDatabase;
      realtimeLastPublishedHashRef.current = nextHash;
      savePublishedSyncState(nextDatabase, result.envelope.updatedAt);
      setAdminBaselineReview(null);
      setCloudSync({
        phase: "saved",
        message: "Admin copy is now the team baseline. Other accounts will load it automatically.",
        lastSavedAt: result.envelope.updatedAt,
        configured: true
      });
    } catch (error) {
      setCloudSync({
        phase: "offline",
        message: error instanceof Error ? error.message : "Could not set the admin copy as the team baseline.",
        lastSavedAt: cloudSync.lastSavedAt,
        configured: true
      });
    } finally {
      setAdminBaselineSaving(false);
    }
  };

  const forceSaveTeamDatabase = async () => {
    if (!LIVE_TEAM_SYNC || !currentUser || readOnly || remoteDisabled) return;
    const databaseToSave = databaseRef.current;
    const databaseToSaveHash = databaseSyncHash(databaseToSave);
    const pending = savePendingTeamChange(databaseToSave);
    pendingTeamChangeHashRef.current = pending.hash;
    setCloudSync((current) => ({
      ...current,
      phase: "saving",
      message: "Saving this cookbook to the team database now..."
    }));

    try {
      const result = await savePublishedDatabase(currentUser.email, databaseToSave);
      if (!result.ok || !result.envelope?.payload.database) {
        setCloudSync({
          phase: isAccessRefreshAuthError(result.error) ? "needsAuth" : "offline",
          message: result.error || "Team save failed. Local browser save is still active.",
          lastSavedAt: cloudSync.lastSavedAt,
          configured: result.configured
        });
        return;
      }

      const savedDatabase = result.envelope.payload.database;
      const savedHash = databaseSyncHash(savedDatabase);
      remoteLoadRef.current = true;
      setDatabase(savedDatabase, { source: "remote" });
      saveDatabase(savedDatabase);
      window.setTimeout(() => {
        remoteLoadRef.current = false;
      }, 0);
      setPublishedDatabase(savedDatabase);
      setPublishedReady(true);
      lastPublishedDatabaseRef.current = savedDatabase;
      lastPublishedHashRef.current = savedHash;
      lastDraftHashRef.current = savedHash;
      lastDraftUpdatedAtRef.current = result.envelope.updatedAt;
      savePublishedSyncState(savedDatabase, result.envelope.updatedAt);
      pendingTeamChangeHashRef.current = "";
      clearPendingTeamChange(databaseToSaveHash);
      clearPendingTeamChange(savedHash);
      setCloudSync({
        phase: "saved",
        message: `Live team changes saved at ${new Date(result.envelope.updatedAt).toLocaleTimeString()}.`,
        lastSavedAt: result.envelope.updatedAt,
        configured: true
      });
    } catch (error) {
      setCloudSync({
        phase: "offline",
        message: error instanceof Error ? error.message : "Team save failed. Local browser save is still active.",
        lastSavedAt: cloudSync.lastSavedAt,
        configured: true
      });
    }
  };

  const rememberExplicitRemoval = (changeId: string) => {
    setExplicitRemovalIds((current) => current.includes(changeId) ? current : [...current, changeId]);
  };

  const openPushReview = () => {
    setPushMessage(
      cloudSync.configured
        ? ""
        : "Cloud sync is not configured yet. Add SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel before pushing globally."
    );
    setPushReviewOpen(true);
  };

  const publishSelectedChanges = async (selectedChangeIds: string[]) => {
    if (!currentUser || !selectedChangeIds.length) return;
    setPushMessage("");
    setCloudSync((current) => ({
      ...current,
      phase: "publishing",
      message: "Pushing selected changes to the team..."
    }));

    try {
      const latestPublished = await fetchPublishedDatabase();
      const basePublished = latestPublished.ok && latestPublished.envelope?.payload.database
        ? latestPublished.envelope.payload.database
        : publishedDatabase;
      const nextPublished = applySelectedPublishChanges(database, basePublished, selectedChangeIds);
      const result = await savePublishedDatabase(currentUser.email, nextPublished);
      if (!result.ok || !result.envelope?.payload.database) {
        const errorMessage = result.error || "Push failed. Nothing was published.";
        setPushMessage(errorMessage);
        setCloudSync({
          phase: "offline",
          message: errorMessage,
          lastSavedAt: cloudSync.lastSavedAt,
          configured: result.configured
        });
        return;
      }

      setPublishedDatabase(result.envelope.payload.database);
      setPublishedReady(true);
      lastPublishedDatabaseRef.current = result.envelope.payload.database;
      lastPublishedHashRef.current = databaseSyncHash(result.envelope.payload.database);
      savePublishedSyncState(result.envelope.payload.database, result.envelope.updatedAt);
      setExplicitRemovalIds((current) => current.filter((id) => !selectedChangeIds.includes(id)));
      setPushReviewOpen(false);
      setPushMessage("");
      setCloudSync({
        phase: "saved",
        message: `Pushed ${selectedChangeIds.length} selected changes for the team.`,
        lastSavedAt: result.envelope.updatedAt,
        configured: true
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Push failed. Nothing was published.";
      setPushMessage(errorMessage);
      setCloudSync({
        phase: "offline",
        message: errorMessage,
        lastSavedAt: cloudSync.lastSavedAt,
        configured: true
      });
    }
  };

  const pullLatestTeamVersion = async () => {
    if (!currentUser) return;
    const confirmed = window.confirm(
      "Pull the latest team version? This replaces this account's private draft in this browser with the live team copy. Anything not pushed from this account will be discarded."
    );
    if (!confirmed) return;

    setPullingLatest(true);
    setPushMessage("Pulling the latest team version...");
    setCloudSync((current) => ({
      ...current,
      phase: "loading",
      message: "Pulling the latest team version..."
    }));

    try {
      const result = await fetchPublishedDatabase();
      if (!result.ok || !result.envelope?.payload.database) {
        const errorMessage = result.error || "No published team version is available yet.";
        setPushMessage(errorMessage);
        setCloudSync({
          phase: "offline",
          message: errorMessage,
          lastSavedAt: cloudSync.lastSavedAt,
          configured: result.configured
        });
        return;
      }

      const remotePublished = result.envelope.payload.database;
      const remoteHash = databaseSyncHash(remotePublished);
      remoteLoadRef.current = true;
      setDatabase(remotePublished, { source: "remote" });
      saveDatabase(remotePublished);
      window.setTimeout(() => {
        remoteLoadRef.current = false;
      }, 0);

      setPublishedDatabase(remotePublished);
      setPublishedReady(true);
      lastPublishedDatabaseRef.current = remotePublished;
      lastPublishedHashRef.current = remoteHash;
      lastDraftHashRef.current = remoteHash;
      lastDraftUpdatedAtRef.current = result.envelope.updatedAt;
      savePublishedSyncState(remotePublished, result.envelope.updatedAt);
      setExplicitRemovalIds([]);

      const draftResult = readOnly ? null : await saveUserDraft(currentUser.email, remotePublished);
      if (draftResult && (!draftResult.ok || !draftResult.envelope?.payload.database)) {
        const warning = draftResult.error || "Pulled locally, but the account draft could not be reset.";
        setPushMessage(warning);
        setCloudSync({
          phase: "offline",
          message: warning,
          lastSavedAt: result.envelope.updatedAt,
          configured: draftResult.configured
        });
        return;
      }

      if (draftResult?.envelope?.payload.database) {
        lastDraftHashRef.current = databaseSyncHash(draftResult.envelope.payload.database);
        lastDraftUpdatedAtRef.current = draftResult.envelope.updatedAt;
      }

      setPushReviewOpen(false);
      setPushMessage("");
      setCloudSync({
        phase: "saved",
        message: "Pulled the latest team version.",
        lastSavedAt: draftResult?.envelope?.updatedAt || result.envelope.updatedAt,
        configured: true
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Could not pull the latest team version.";
      setPushMessage(errorMessage);
      setCloudSync({
        phase: "offline",
        message: errorMessage,
        lastSavedAt: cloudSync.lastSavedAt,
        configured: true
      });
    } finally {
      setPullingLatest(false);
    }
  };

  const resolveSyncConflicts = (choice: "team" | "mine") => {
    if (!syncConflictReview || !currentUser) {
      setSyncConflictReview(null);
      return;
    }

    if (choice === "mine") {
      setSyncConflictReview(null);
      setCloudSync((current) => ({
        ...current,
        message: "Kept your private versions for the overlapping team changes."
      }));
      return;
    }

    const nextDatabase = applyTeamConflictChoices(
      database,
      syncConflictReview.teamDatabase,
      syncConflictReview.conflicts
    );
    const nextHash = databaseSyncHash(nextDatabase);
    remoteLoadRef.current = true;
    setDatabase(nextDatabase, { source: "remote" });
    saveDatabase(nextDatabase);
    window.setTimeout(() => {
      remoteLoadRef.current = false;
    }, 0);
    lastDraftHashRef.current = nextHash;
    lastDraftUpdatedAtRef.current = latestSyncDate(lastDraftUpdatedAtRef.current, syncConflictReview.teamUpdatedAt);
    setExplicitRemovalIds((current) =>
      current.filter((id) => !syncConflictReview.conflicts.some((conflict) => conflictToRemovalId(conflict) === id))
    );
    setSyncConflictReview(null);
    setCloudSync({
      phase: "saved",
      message: "Used the team version for the overlapping changes.",
      lastSavedAt: syncConflictReview.teamUpdatedAt,
      configured: true
    });

    if (!readOnly) {
      void saveUserDraft(currentUser.email, nextDatabase)
        .then((draftResult) => {
          if (!draftResult.ok || !draftResult.envelope?.payload.database) return;
          lastDraftHashRef.current = databaseSyncHash(draftResult.envelope.payload.database);
          lastDraftUpdatedAtRef.current = latestSyncDate(lastDraftUpdatedAtRef.current, draftResult.envelope.updatedAt);
        })
        .catch(() => {});
    }
  };

  const upsertEntry = (entry: LoreEntry, options: { openDetail?: boolean } = {}) => {
    if (readOnly) return;
    const normalized = normalizeEntry({ ...entry, updatedAt: new Date().toISOString() });
    setDatabase((current) => ({
      ...current,
      entries: current.entries.some((item) => item.id === normalized.id)
        ? current.entries.map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...current.entries]
    }));
    if (options.openDetail !== false) {
      setSelectedEntry(normalized);
    }
  };

  const duplicateEntry = (entry: LoreEntry) => {
    if (readOnly) return;
    const duplicate = normalizeEntry({
      ...entry,
      id: `${slugify(entry.title)}-copy-${Date.now()}`,
      title: `${entry.title} Copy`,
      status: entry.status,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    setDatabase((current) => ({ ...current, entries: [duplicate, ...current.entries] }));
    setSelectedEntry(duplicate);
    setSelectedReferenceKeyword("");
  };

  const deleteEntry = (entry: LoreEntry) => {
    if (readOnly || freelancerMode) return;
    rememberExplicitRemoval(`entry:${entry.id}:removed`);
    setDatabase((current) => ({
      ...current,
      entries: current.entries.filter((item) => item.id !== entry.id)
    }));
    setSelectedEntry(null);
  };

  const createEntry = () => {
    if (readOnly) return;
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    if (activeView === "bestiary") {
      const creature = createBlankBestiaryCreature();
      setDatabase((current) => ({ ...current, bestiary: [creature, ...(current.bestiary || [])] }));
      return;
    }
    const category = categoryForView(activeView);
    const blank = createBlankEntry(category);
    setDatabase((current) => ({ ...current, entries: [blank, ...current.entries] }));
    setSelectedEntry(blank);
    setSelectedReferenceKeyword("");
  };

  const openEntry = (entry: LoreEntry) => {
    if (!ensureEntryAccess(entry)) return;
    setDetailReturnTarget(captureDetailReturnTarget());
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setSelectedEntry(entry);
    setSelectedReferenceKeyword("");
  };

  const submitSearch = () => {
    if (!searchQuery.trim()) return;
    if (!ensureViewAccess("search", "Search")) return;
    setCommittedSearch(searchQuery.trim());
    setReferenceQuery("");
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setActiveView("search");
  };

  const openAllReferences = (keyword: string) => {
    if (!visibleEntries.some((entry) => searchEntries([entry], keyword).length > 0)) {
      setLockedAccessNotice({
        title: "References are locked",
        message: "Those references are in a cookbook section that is still under development and locked for your current access."
      });
      return;
    }
    setSearchQuery(keyword);
    setCommittedSearch(keyword);
    setReferenceQuery(keyword);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setActiveView("search");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openKeywordReference = (keyword: string) => {
    if (!visibleEntries.some((entry) => searchEntries([entry], keyword).length > 0)) {
      setLockedAccessNotice({
        title: "Reference is locked",
        message: "That linked lore reference is in a cookbook section that is still under development and locked for your current access."
      });
      return;
    }
    setKeywordPopup(keyword);
  };

  const openEntryFromKeywordPopup = (entry: LoreEntry) => {
    if (!ensureEntryAccess(entry)) return;
    setDetailReturnTarget(captureDetailReturnTarget());
    setArtVaultDashboardOpen(false);
    setSelectedEntry(entry);
    setSelectedReferenceKeyword(keywordPopup);
    setKeywordPopup("");
  };

  const closeCharacterDetailPage = () => {
    const target = detailReturnTarget;
    setDetailReturnTarget(null);
    setKeywordPopup("");

    if (!target) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setArtVaultDashboardOpen(false);
      setFavoritesOpen(false);
      setActiveView("characters");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (isViewLocked(target.activeView)) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setArtVaultDashboardOpen(false);
      setFavoritesOpen(false);
      setActiveView("dashboard");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const returnEntry = target.selectedEntryId
      ? database.entries.find((entry) => entry.id === target.selectedEntryId) || null
      : null;
    setActiveView(target.activeView);
    setSelectedEntry(returnEntry && !entryViewIsLocked(returnEntry) ? returnEntry : null);
    setSelectedBestiaryCreatureId(target.selectedBestiaryCreatureId);
    setSelectedReferenceKeyword(target.selectedReferenceKeyword);
    setFavoritesOpen(target.favoritesOpen);
    setArtVaultDashboardOpen(target.artVaultDashboardOpen);
    setArtBinderOpen(target.artBinderOpen);
    setArtBinderFilter(target.artBinderFilter);
    setQuestDashboardOpen(target.questDashboardOpen);
    setProfileOpen(target.profileOpen);
    window.setTimeout(() => window.scrollTo({ top: target.scrollY, behavior: "smooth" }), 0);
  };

  const goToCharactersPage = () => {
    if (!ensureViewAccess("characters")) return;
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setActiveView("characters");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const goToBestiaryPage = () => {
    if (!ensureViewAccess("bestiary")) return;
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setActiveView("bestiary");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openWorldBuildingEntry = (category: WorldBuildingFocusTarget["category"], entryId: string) => {
    if (!ensureViewAccess("world", "World Building")) return;
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setWorldBuildingFocus({ category, entryId, nonce: Date.now() });
    setActiveView("world");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const navigate = (view: ActiveView) => {
    if (!ensureViewAccess(view)) return;
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(view === "artVault");
    if (view !== "artVault") {
      setArtBinderOpen(false);
      setArtBinderFilter(null);
    }
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    if (view === "storyJourney" || view === "combat") setFocusSidebarOpen(false);
    if (view !== "bestiary") setSelectedBestiaryCreatureId("");
    if (view !== "world") setWorldBuildingFocus(null);
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openFavorites = () => {
    if (freelancerMode) {
      showLockedViewNotice("dashboard", "Favorites");
      return;
    }
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openQuestDashboard = () => {
    if (freelancerMode) {
      showLockedViewNotice("quests", "Personal Quest Dashboard");
      return;
    }
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setProfileOpen(false);
    setQuestDashboardOpen(true);
    setAssignMode(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openProfile = () => {
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(true);
    setAssignMode(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleFavoriteById = (kind: FavoriteKind, id: string) => {
    setFavorites((current) => toggleFavorite(current, kind, id));
  };

  const isEntryFavorite = (entry: LoreEntry) => favoriteIncludes(favorites, "entry", entry.id);
  const isCreatureFavorite = (creature: BestiaryCreature) => favoriteIncludes(favorites, "creature", creature.id);

  const openFavoriteCreature = (creature: BestiaryCreature) => {
    if (!ensureViewAccess("bestiary")) return;
    setDetailReturnTarget(captureDetailReturnTarget());
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setSelectedBestiaryCreatureId(creature.id);
    setActiveView("bestiary");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openQuestAssignment = (assignment: AssignmentRecord) => {
    const targetView = assignment.targetRoute.startsWith("world:")
      ? "world"
      : assignment.targetRoute.startsWith("character:")
        ? "characters"
        : assignment.targetRoute.startsWith("bestiary:")
          ? "bestiary"
          : assignment.targetRoute.startsWith("art-binder:")
            ? "artVault"
            : assignment.targetRoute.startsWith("roadmap:")
              ? "roadmap"
              : assignment.targetRoute.startsWith("combat:")
                ? "combat"
              : null;
    if (targetView && !ensureViewAccess(targetView)) return;

    setFocusedAssignment(assignment);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setFavoritesOpen(false);
    setArtVaultDashboardOpen(false);
    setAssignMode(false);

    if (assignment.targetRoute.startsWith("world:")) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setActiveView("world");
    } else if (assignment.targetRoute.startsWith("character:")) {
      const entry = database.entries.find((candidate) => candidate.id === assignment.entryId);
      if (entry) {
        setSelectedEntry(entry);
        setSelectedReferenceKeyword("");
        setActiveView("characters");
      }
    } else if (assignment.targetRoute.startsWith("bestiary:")) {
      setSelectedEntry(null);
      setSelectedBestiaryCreatureId(assignment.entryId);
      setActiveView("bestiary");
    } else if (assignment.targetRoute.startsWith("art-binder:")) {
      const [, rawKind, subjectId, encodedCategory, encodedSectionId, encodedSlotId] = assignment.targetRoute.split(":");
      const kind = normalizeArtBinderKind(rawKind);
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setSelectedBestiaryCreatureId("");
      setArtBinderFilter({
        kind,
        subjectId: subjectId || assignment.entryId,
        category: encodedCategory ? decodeURIComponent(encodedCategory) : undefined,
        sectionId: encodedSectionId ? decodeURIComponent(encodedSectionId) : undefined,
        slotId: encodedSlotId ? decodeURIComponent(encodedSlotId) : undefined,
        focusNonce: Date.now()
      });
      setArtBinderOpen(true);
      setArtVaultDashboardOpen(true);
      setActiveView("artVault");
    } else if (assignment.targetRoute.startsWith("roadmap:")) {
      const [, , itemId] = assignment.targetRoute.split(":");
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setSelectedBestiaryCreatureId("");
      setArtBinderOpen(false);
      setArtBinderFilter(null);
      setArtVaultDashboardOpen(false);
      setActiveView("roadmap");
      window.setTimeout(() => scrollToRoadmapItem(itemId || assignment.entryId), 350);
      window.setTimeout(() => scrollToRoadmapItem(itemId || assignment.entryId), 900);
    } else if (assignment.targetRoute.startsWith("combat:")) {
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setSelectedBestiaryCreatureId("");
      setArtBinderOpen(false);
      setArtVaultDashboardOpen(false);
      setActiveView("combat");
    }

    window.setTimeout(() => scrollToAssignmentModule(assignment.moduleId), 350);
    window.setTimeout(() => scrollToAssignmentModule(assignment.moduleId), 900);
  };

  const upsertCreature = (creature: BestiaryCreature) => {
    if (readOnly) return;
    const normalized = normalizeBestiaryCreature({ ...creature, updatedAt: new Date().toISOString() });
    setDatabase((current) => ({
      ...current,
      bestiary: (current.bestiary || []).some((item) => item.id === normalized.id)
        ? (current.bestiary || []).map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...(current.bestiary || [])]
    }));
  };

  const deleteCreature = (creatureId: string) => {
    if (readOnly || freelancerMode) return;
    rememberExplicitRemoval(`creature:${creatureId}:removed`);
    setDatabase((current) => ({
      ...current,
      bestiary: (current.bestiary || []).filter((creature) => creature.id !== creatureId)
    }));
  };

  const upsertBestiaryCategoryArtVault = (vault: BestiaryCategoryArtVault) => {
    if (readOnly) return;
    const normalized = normalizeBestiaryCategoryArtVault({ ...vault, updatedAt: new Date().toISOString() }, vault.categoryName, database.bestiary || []);
    setDatabase((current) => ({
      ...current,
      bestiaryCategoryVaults: (current.bestiaryCategoryVaults || []).some((item) => item.id === normalized.id)
        ? (current.bestiaryCategoryVaults || []).map((item) => (item.id === normalized.id ? normalized : item))
        : [normalized, ...(current.bestiaryCategoryVaults || [])]
    }));
  };

  const updateWorldBuilding = (worldBuilding: LoreDatabase["worldBuilding"]) => {
    if (readOnly) return;
    setDatabase((current) => ({ ...current, worldBuilding }));
  };
  const updateStoryJourney = useCallback((storyJourney: NonNullable<LoreDatabase["storyJourney"]>) => {
    setDatabase((current) => ({ ...current, storyJourney }));
  }, [setDatabase]);
  // The Story Journey's second journal. It is saved with the team data from the first change an editor makes to it.
  const updateStoryJourneyGameScript = useCallback((storyJourneyGameScript: NonNullable<LoreDatabase["storyJourneyGameScript"]>) => {
    setDatabase((current) => ({ ...current, storyJourneyGameScript }));
  }, [setDatabase]);
  // Until an editor changes it, the Game Script journal is the copy that ships with the app, shown with the
  // team's reader look and speech bubble.
  const gameScriptStoryJourney = useMemo(() => database.storyJourneyGameScript || {
    ...GAME_SCRIPT_STORY_JOURNEY,
    readerAppearance: database.storyJourney?.readerAppearance,
    dialogueBubbleImageUrl: database.storyJourney?.dialogueBubbleImageUrl,
    dialogueBubbleImageFit: database.storyJourney?.dialogueBubbleImageFit
  }, [database.storyJourney?.dialogueBubbleImageFit, database.storyJourney?.dialogueBubbleImageUrl, database.storyJourney?.readerAppearance, database.storyJourneyGameScript]);
  const [storyJourneyEdition, setStoryJourneyEdition] = useState<StoryJourneyEditionId>(() => loadStoryJourneyEdition());
  const changeStoryJourneyEdition = useCallback((edition: StoryJourneyEditionId) => {
    saveStoryJourneyEdition(edition);
    setStoryJourneyEdition(edition);
  }, []);
  const updateCombat = useCallback((combat: NonNullable<LoreDatabase["combat"]>) => {
    if (readOnly) return;
    setDatabase((current) => ({ ...current, combat }));
  }, [readOnly, setDatabase]);

  const createLinkedStoryReference = (input: StoryReferenceDraftInput): StoryReference => {
    const reference = createStoryReference(input, databaseRef.current.storyReferences.map((item) => item.id));
    setDatabase((current) => ({
      ...current,
      storyReferences: [reference, ...(current.storyReferences || [])]
    }));
    return reference;
  };

  const saveStoryReference = (reference: StoryReference, mode: "update" | "newVersion") => {
    if (readOnly) return;
    const now = new Date().toISOString();
    if (mode === "newVersion") {
      const nextId = createStoryReferenceId(reference.title, databaseRef.current.storyReferences.map((item) => item.id));
      const nextReference = normalizeStoryReference({
        ...reference,
        id: nextId,
        title: `${reference.title} Version`,
        createdAt: now,
        lastEditedAt: now,
        versions: []
      });
      setDatabase((current) => ({
        ...current,
        storyReferences: [nextReference, ...(current.storyReferences || [])]
      }));
      setStoryReferenceFocusId(nextReference.id);
      return;
    }

    setDatabase((current) => {
      const existing = (current.storyReferences || []).find((item) => item.id === reference.id);
      const nextReference = normalizeStoryReference({
        ...reference,
        lastEditedAt: now,
        versions: existing
          ? [createStoryReferenceVersion(existing), ...(existing.versions || [])].slice(0, 30)
          : reference.versions
      });
      return {
        ...current,
        storyReferences: existing
          ? current.storyReferences.map((item) => item.id === nextReference.id ? nextReference : item)
          : [nextReference, ...(current.storyReferences || [])]
      };
    });
    setStoryReferenceFocusId(reference.id);
  };

  const restoreStoryReferenceVersion = (storyReferenceId: string, versionId: string) => {
    if (readOnly) return;
    setDatabase((current) => ({
      ...current,
      storyReferences: (current.storyReferences || []).map((reference) => {
        if (reference.id !== storyReferenceId) return reference;
        const version = (reference.versions || []).find((item) => item.id === versionId);
        if (!version) return reference;
        return normalizeStoryReference({
          ...reference,
          title: version.previousTitle,
          shortSummary: version.previousShortSummary,
          fullDescription: version.previousFullDescription,
          canonStatus: version.previousCanonStatus,
          spoilerLevel: version.previousSpoilerLevel,
          lastEditedAt: new Date().toISOString(),
          versions: [createStoryReferenceVersion(reference, "Saved before restoring an older version."), ...(reference.versions || [])].slice(0, 30)
        });
      })
    }));
    setStoryReferenceFocusId(storyReferenceId);
  };

  const saveGlossaryTerm = (term: LoreDatabase["glossaryTerms"][number]) => {
    if (readOnly) return;
    const normalized = normalizeGlossaryTerm(term);
    setDatabase((current) => ({
      ...current,
      glossaryTerms: (current.glossaryTerms || []).some((item) => item.id === normalized.id)
        ? current.glossaryTerms.map((item) => item.id === normalized.id ? normalized : item)
        : [normalized, ...(current.glossaryTerms || [])]
    }));
  };

  const openStorySource = (storyReferenceId: string) => {
    if (!storyReferenceId) return;
    if (!ensureViewAccess("story", "Story Source of Truth")) return;
    setStoryReferenceFocusId(storyReferenceId);
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setWorldBuildingFocus(null);
    setActiveView("story");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openStoryReferenceTarget = (target: StoryReferenceBacklink) => {
    if (target.targetType === "entry") {
      const entry = databaseRef.current.entries.find((candidate) => candidate.id === target.targetId);
      if (entry) openEntry(entry);
      return;
    }

    if (target.targetType === "world" && isWorldBuildingCategoryId(target.targetCategory)) {
      openWorldBuildingEntry(target.targetCategory, target.targetId);
      return;
    }

    if (target.targetType === "creature") {
      const creature = (databaseRef.current.bestiary || []).find((candidate) => candidate.id === target.targetId);
      if (creature) openBestiaryCreature(creature);
    }
  };

  const linkStoryReferenceToTarget = (target: StoryReferenceBacklink, storyReferenceId: string) => {
    if (readOnly || !storyReferenceId) return;
    setDatabase((current) => {
      if (target.targetType === "entry") {
        return {
          ...current,
          entries: current.entries.map((entry) =>
            entry.id === target.targetId
              ? normalizeEntry({
                  ...entry,
                  linkedStoryReferenceIds: normalizeLinkedStoryReferenceIds([...entry.linkedStoryReferenceIds, storyReferenceId]),
                  updatedAt: new Date().toISOString()
                })
              : entry
          )
        };
      }

      if (target.targetType === "world" && isWorldBuildingCategoryId(target.targetCategory)) {
        const category = target.targetCategory;
        return {
          ...current,
          worldBuilding: {
            ...current.worldBuilding,
            [category]: (current.worldBuilding[category] || []).map((entry) =>
              entry.id === target.targetId
                ? {
                    ...entry,
                    linkedStoryReferenceIds: normalizeLinkedStoryReferenceIds([...entry.linkedStoryReferenceIds, storyReferenceId]),
                    updatedAt: new Date().toISOString()
                  }
                : entry
            )
          }
        };
      }

      if (target.targetType === "creature") {
        return {
          ...current,
          bestiary: (current.bestiary || []).map((creature) =>
            creature.id === target.targetId
              ? normalizeBestiaryCreature({
                  ...creature,
                  linkedStoryReferenceIds: normalizeLinkedStoryReferenceIds([...creature.linkedStoryReferenceIds, storyReferenceId]),
                  updatedAt: new Date().toISOString()
                })
              : creature
          )
        };
      }

      return current;
    });
  };

  const openBestiaryCreature = (creature: BestiaryCreature) => {
    if (!ensureViewAccess("bestiary")) return;
    setDetailReturnTarget(captureDetailReturnTarget());
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setSelectedBestiaryCreatureId(creature.id);
    setActiveView("bestiary");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openDevelopmentBoardLinkedEntity = (type: string, id: string, category: string) => {
    if (type === "entry") {
      const entry = databaseRef.current.entries.find((candidate) => candidate.id === id);
      if (entry) openEntry(entry);
      return;
    }
    if (type === "creature") {
      const creature = (databaseRef.current.bestiary || []).find((candidate) => candidate.id === id);
      if (creature) openBestiaryCreature(creature);
      return;
    }
    if (type === "world" && isWorldBuildingCategoryId(category)) {
      openWorldBuildingEntry(category, id);
      return;
    }
    if (type === "story-reference") {
      openStorySource(id);
      return;
    }
    if (type === "roadmap-item") {
      navigate("roadmap");
    }
  };

  const openScribeChangedTarget = (target: AssistantChangedTarget) => {
    if (target.kind === "entry" && target.entryId) {
      const entry = database.entries.find((candidate) => candidate.id === target.entryId);
      if (entry && !ensureEntryAccess(entry)) return;
    }
    if ((target.kind === "creature" || target.kind === "bestiaryCategory") && !ensureViewAccess("bestiary")) return;
    if (target.kind === "worldEntry" && !ensureViewAccess("world", "World Building")) return;

    setDetailReturnTarget(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setArtVaultDashboardOpen(false);
    setArtBinderFilter(null);
    setFocusedAssignment(null);

    if (target.kind === "entry" && target.entryId) {
      const entry = database.entries.find((candidate) => candidate.id === target.entryId);
      if (entry) {
        setSelectedEntry(entry);
        setActiveView(categoryToView(entry.category));
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    if (target.kind === "creature" && target.creatureId) {
      setSelectedEntry(null);
      setSelectedBestiaryCreatureId(target.creatureId);
      setActiveView("bestiary");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target.kind === "worldEntry" && target.worldCategory && target.worldEntryId) {
      setSelectedEntry(null);
      setSelectedBestiaryCreatureId("");
      setActiveView("world");
      setWorldBuildingFocus({
        category: target.worldCategory as WorldBuildingFocusTarget["category"],
        entryId: target.worldEntryId,
        nonce: Date.now()
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (target.kind === "bestiaryCategory") {
      setSelectedEntry(null);
      setSelectedBestiaryCreatureId("");
      setActiveView("bestiary");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setSelectedEntry(null);
    setSelectedBestiaryCreatureId("");
    setActiveView("search");
  };

  const openArtVaultDashboard = () => {
    if (readOnly) return;
    if (!ensureViewAccess("artVault", "Art Vault")) return;
    setDetailReturnTarget(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setArtBinderOpen(false);
    setArtBinderFilter(null);
    setArtVaultDashboardOpen(true);
    setActiveView("artVault");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openArtBinder = (filter: ArtBinderInitialFilter | null = null) => {
    if (readOnly) return;
    if (!ensureViewAccess("artVault", "Art Vault")) return;
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setArtBinderSessionState(null);
    setArtBinderFilter(filter);
    setArtBinderOpen(true);
    setArtVaultDashboardOpen(true);
    setActiveView("artVault");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openGwenToolBinder = (entryId?: string) => {
    if (readOnly) return;
    if (!ensureViewAccess("characters")) return;
    const entry = entryId
      ? database.entries.find((candidate) => candidate.id === entryId)
      : database.entries.find((candidate) => isCharacterEntry(candidate) && /\bgwen\b/i.test(candidate.title));
    if (!entry) {
      goToCharactersPage();
      return;
    }
    setDetailReturnTarget(captureDetailReturnTarget());
    setSelectedEntry(entry);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setSelectedBestiaryCreatureId("");
    setArtBinderOpen(false);
    setArtBinderFilter(null);
    setArtBinderSessionState(null);
    setArtVaultDashboardOpen(false);
    setCharacterToolVaultRequest({ entryId: entry.id, nonce: Date.now() });
    setActiveView("characters");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const signOut = () => {
    clearAppSessionUiState();
    void endAppSession();
    // Desktop app: also forget the session the STL Launcher handed over, so it is not restored.
    void signOutOfDesktopHost();
    clearGoogleAccount();
    disableGoogleAutoSelect();
    setAppSessionStatus("signedOut");
    setCurrentUser(null);
    setSelectedEntry(null);
    setSelectedReferenceKeyword("");
    setKeywordPopup("");
    setArtVaultDashboardOpen(false);
    setFavoritesOpen(false);
    setQuestDashboardOpen(false);
    setProfileOpen(false);
    setFocusedAssignment(null);
  };

  const refreshCurrentUserAccess = () => {
    if (!currentUser) return;
    const access = getGoogleUserAccess(currentUser.email);
    if (!access) {
      signOut();
      return;
    }
    const updatedUser = { ...currentUser, role: access.role };
    saveGoogleAccount(updatedUser);
    setCurrentUser(updatedUser);
  };

  const updateAccessUsersFromSettings = (users: Parameters<typeof saveAccessUsers>[0]) => {
    saveAccessUsers(users);
    setAppSyncSettings((current) => normalizeAppSyncSettings({ ...current, accessUsers: users }));
    refreshCurrentUserAccess();
  };

  const updateAppSyncSettings = (settings: typeof appSyncSettings) => {
    const normalized = normalizeAppSyncSettings(settings);
    saveAccessUsers(normalized.accessUsers);
    setAppSyncSettings(normalized);
    refreshCurrentUserAccess();
  };

  useEffect(() => {
    if (!currentUser || remoteDisabled || canAccessSettings || !appSessionReady) return;
    let cancelled = false;

    const refreshAccessFromSharedSettings = async () => {
      const settingsResult = await fetchRemoteAppSettings();
      if (cancelled) return;
      if (!settingsResult.ok) {
        if (isAccessRefreshAuthError(settingsResult.error)) {
          setCloudSync((current) => ({
            ...current,
            phase: "needsAuth",
            message: "Your cookbook session is still active. Google verification is temporarily paused; your account remains signed in."
          }));
        }
        return;
      }
      if (!settingsResult.envelope?.payload) return;

      const remoteSettings = normalizeAppSyncSettings(settingsResult.envelope.payload);
      saveAppSyncSettings(remoteSettings);
      saveAccessUsers(remoteSettings.accessUsers);
      setAppSyncSettings(remoteSettings);

      const currentEmail = currentUser.email.trim().toLowerCase();
      const access = remoteSettings.accessUsers.find((user) => user.email === currentEmail);
      if (!access) {
        void endAppSession();
        clearGoogleAccount();
        setCurrentUser(null);
        setLockedAccessNotice({
          title: "Access removed",
          message: "Your Tavern Cook Book access was removed by an admin."
        });
        return;
      }

      if (access.role !== currentUser.role) {
        const updatedUser = { ...currentUser, role: access.role };
        saveGoogleAccount(updatedUser);
        setCurrentUser(updatedUser);
        setLockedAccessNotice({
          title: "Access updated",
          message: `Your role is now ${access.role}. Locked cookbook sections will close automatically.`
        });
      }
    };

    const handleFocus = () => {
      void refreshAccessFromSharedSettings();
    };
    const interval = window.setInterval(handleFocus, 12_000);
    window.addEventListener("focus", handleFocus);
    void refreshAccessFromSharedSettings();

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
  }, [currentUser?.email, currentUser?.role, remoteDisabled, canAccessSettings, appSessionReady]);

  useEffect(() => {
    const openSpriteAnimator = () => {
      if (!ensureViewAccess("spriteAnimator", "Sprite Sheet Cutter")) return;
      setDetailReturnTarget(null);
      setSelectedEntry(null);
      setSelectedReferenceKeyword("");
      setKeywordPopup("");
      setArtVaultDashboardOpen(false);
      setArtBinderFilter(null);
      setFavoritesOpen(false);
      setQuestDashboardOpen(false);
      setProfileOpen(false);
      setSelectedBestiaryCreatureId("");
      setActiveView("spriteAnimator");
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    window.addEventListener("tavern:open-sprite-animator", openSpriteAnimator);
    return () => window.removeEventListener("tavern:open-sprite-animator", openSpriteAnimator);
  }, [ensureViewAccess]);
  const themeClassName = theme === "dream" ? "theme-dream" : "theme-light";
  const desktopBrowserAuthMode = isDesktopBrowserAuthRequest();
  const workspaceFocusMode = activeView === "storyJourney" || activeView === "combat";
  const focusContext = activeView === "combat" ? "combat" : "story";
  const sharedAssignmentIds = assignmentIdsFromLocation();
  // An art request's link (`?artRequest=`) opens its upload page the same way: no sidebar, just the page.
  const sharedArtRequestId = artRequestIdFromLocation(window.location.search);
  const assignmentShareMode = sharedAssignmentIds.length > 0 || Boolean(sharedArtRequestId);

  if (!currentUser && workshopOffline) {
    return (
      <div className={themeClassName}>
        <main className="access-gate">
          <section className="access-card">
            <p className="access-eyebrow">Workshop Offline Preview</p>
            <h1 className="font-display">STL Productionz</h1>
            <p>Opening The Tavern Cook Book from local source. Team services stay disconnected.</p>
          </section>
        </main>
        <WorkshopModeBadge />
      </div>
    );
  }

  if (!currentUser || desktopBrowserAuthMode) {
    return (
      <div className={themeClassName}>
        <AccessGate onSignIn={setCurrentUser} />
        <WorkshopModeBadge />
      </div>
    );
  }

  return (
    <div className={themeClassName}>
      <LoreKeywordProvider keywords={loreKeywords} onKeywordClick={openKeywordReference}>
      <RealtimeCollaborationContext.Provider value={realtimeContextValue}>
      <RealtimeRoomBridge
        key={`${currentUser.email}:${currentUser.role}:${appSessionRevision}`}
        currentUser={currentUser}
        database={database}
        canonicalDatabase={publishedReady ? publishedDatabase : database}
        canonicalReady={publishedReady}
        activeView={activeView}
        selectedEntry={selectedEntry}
        selectedBestiaryCreatureId={selectedBestiaryCreatureId}
        enabled={Boolean(currentUser && !remoteDisabled && appSessionReady)}
        onDatabaseFromRoom={handleRealtimeDatabase}
        onPublisherReady={handleRealtimePublisherReady}
        onResetterReady={handleRealtimeResetterReady}
        onPresenceUpdaterReady={handleRealtimePresenceUpdaterReady}
        onUsersChange={setRealtimeUsers}
        onStatusChange={(status) => {
          setRealtimeStatus(status);
          if (/failed:.*(?:auth|session|google|credential)/i.test(status)) {
            setAppSessionStatus("needsAuth");
          }
        }}
      />
      <GameChangesProvider
        enabled={!remoteDisabled && !readOnly && appSessionReady}
        currentUser={currentUser}
        onOpenPage={() => navigate("gameChanges")}
      >
      <div className={`app-shell flex min-h-screen ${workspaceFocusMode ? "workspace-focus-mode" : ""} ${activeView === "combat" ? "combat-focus-mode" : ""}`}>
        {!assignmentShareMode && workspaceFocusMode && !focusSidebarOpen && (
          <button
            className="story-sidebar-peek"
            onClick={() => {
              setFocusSidebarOpen(true);
              if (window.innerWidth < 1024) setMobileNavOpen(true);
            }}
            title="Open Cook Book navigation"
            aria-label="Open Cook Book navigation"
          >
            <Icon name="ChefHat" className="h-5 w-5" />
          </button>
        )}
        {!assignmentShareMode && workspaceFocusMode && focusSidebarOpen && (
          <button className="story-sidebar-backdrop" onClick={() => setFocusSidebarOpen(false)} aria-label="Close Cook Book navigation" />
        )}
        {!assignmentShareMode && (!workspaceFocusMode || focusSidebarOpen) && (
          <div className={workspaceFocusMode ? "story-focus-sidebar" : ""}>
            <Sidebar
              database={database}
              activeView={activeView}
              collapsed={workspaceFocusMode ? false : sidebarCollapsed}
              mobileOpen={mobileNavOpen}
              onNavigate={navigate}
              onToggleCollapsed={() => workspaceFocusMode ? setFocusSidebarOpen(false) : setSidebarCollapsed((value) => !value)}
              onCloseMobile={() => {
                setMobileNavOpen(false);
                if (workspaceFocusMode) setFocusSidebarOpen(false);
              }}
              readOnly={readOnly}
              storageWarning={storageWarning}
              currentUser={currentUser}
              onOpenProfile={openProfile}
              onSignOut={signOut}
              onOpenTavernScribe={canUseTavernScribe ? () => setTavernScribeOpen(true) : undefined}
              onOpenQuestDashboard={freelancerMode ? undefined : openQuestDashboard}
              onOpenPushChanges={LIVE_TEAM_SYNC ? undefined : openPushReview}
              onForceLiveSync={forceSaveTeamDatabase}
              questCount={currentQuestCount}
              pendingPublishCount={pendingPublishCount}
              canAccessSettings={canAccessSettings}
              hiddenViewIds={hiddenViewIds}
              syncLabel={cloudSync.message}
              syncName="Live Sync"
              syncActionTitle="Click to save this cookbook for everyone now"
              syncWorking={cloudSync.phase === "publishing" || cloudSync.phase === "saving" || cloudSync.phase === "loading"}
              liveUsers={realtimeUsers}
              liveStatus={realtimeStatus}
            />
          </div>
        )}

        <main className="min-w-0 flex-1">
          <AssignmentProvider
            assignMode={assignMode}
            assignments={assignments}
            currentUser={currentUser}
            teamMembers={teamMembers}
            questCategories={questCategories}
            focusedAssignment={focusedAssignment}
            onAssignmentsChange={setAssignments}
            onOpenQuestDashboard={freelancerMode ? undefined : openQuestDashboard}
          >
          {sharedArtRequestId ? (
            <ArtRequestPage requestId={sharedArtRequestId} />
          ) : assignmentShareMode ? (
            <AssignmentHandoffPage
              assignmentIds={sharedAssignmentIds}
              assignments={assignments}
              teamMembers={teamMembers}
              currentUser={currentUser}
              database={database}
              ready={appSessionReady && publishedReady}
              onDatabaseChange={updateDatabase}
              onOpenAssignment={openQuestAssignment}
            />
          ) : (
          <div className={assignMode ? "assign-mode" : ""}>
          {workspaceFocusMode ? (
            <StoryFocusMenu
              focusContext={focusContext}
              theme={theme}
              activeView={activeView}
              hiddenViewIds={hiddenViewIds}
              readOnly={readOnly}
              canAccessSettings={canAccessSettings}
              favoritesCount={favorites.length}
              favoritesOpen={favoritesOpen}
              assignMode={assignMode}
              onThemeChange={setTheme}
              onNavigate={navigate}
              onOpenFavorites={!freelancerMode ? openFavorites : undefined}
              onToggleAssignMode={!readOnly && !freelancerMode ? () => setAssignMode((value) => !value) : undefined}
            />
          ) : (
            <TopBar
              theme={theme}
              searchQuery={searchQuery}
              artVaultProgress={!readOnly ? artVaultProgress : undefined}
              onThemeChange={setTheme}
              onSearchQueryChange={setSearchQuery}
              onSubmitSearch={submitSearch}
              onCreateEntry={!freelancerMode ? createEntry : undefined}
              onOpenArtVaultDashboard={!readOnly ? openArtVaultDashboard : undefined}
              onOpenFavorites={!freelancerMode ? openFavorites : undefined}
              onOpenMobileNav={() => setMobileNavOpen(true)}
              readOnly={readOnly}
              favoritesCount={favorites.length}
              favoritesOpen={favoritesOpen}
              assignMode={assignMode}
              onToggleAssignMode={!readOnly && !freelancerMode ? () => setAssignMode((value) => !value) : undefined}
            />
          )}

          {profileOpen ? (
            <ProfilePage
              currentUser={currentUser}
              accessUsers={appSyncSettings.accessUsers}
              teamMembers={teamMembers}
              profiles={userProfiles}
              onTeamMembersChange={setTeamMembers}
              onProfilesChange={setUserProfiles}
              onOpenQuestDashboard={freelancerMode ? undefined : openQuestDashboard}
              onBack={() => setProfileOpen(false)}
            />
          ) : questDashboardOpen ? (
            <QuestDashboard
              currentUser={currentUser}
              assignments={assignments}
              teamMembers={teamMembers}
              questCategories={questCategories}
              onAssignmentsChange={setAssignments}
              onQuestCategoriesChange={setQuestCategories}
              onOpenAssignment={openQuestAssignment}
              onBack={() => setQuestDashboardOpen(false)}
            />
          ) : favoritesOpen ? (
            <FavoritesPage
              database={database}
              favorites={favorites}
              onOpenEntry={openEntry}
              onOpenCreature={openFavoriteCreature}
              onToggleFavorite={toggleFavoriteById}
            />
          ) : activeView === "artVault" && !readOnly ? (
            <ArtVaultDashboard
              database={database}
              readOnly={readOnly}
              canManageStructure={!freelancerMode}
              canOpenSourcePages={!freelancerMode}
              onDatabaseChange={updateDatabase}
              onNavigate={navigate}
              onOpenEntry={openEntry}
              initialBinderFilter={artBinderFilter}
              initialBinderOpen={artBinderOpen}
              initialBinderSessionState={artBinderSessionState}
              onClearBinderFilter={() => {
                setArtBinderFilter(null);
                setArtBinderOpen(false);
              }}
              onBinderVisibilityChange={(open, filter) => {
                setArtBinderOpen(open);
                setArtBinderFilter(filter);
                if (open) setArtBinderSessionState(null);
              }}
              onBinderSessionStateChange={setArtBinderSessionState}
              onOpenGwenToolBinder={openGwenToolBinder}
            />
          ) : selectedCharacterEntry ? (
            <CharacterDetailPage
              entry={selectedCharacterEntry}
              characterEntries={visibleEntries.filter(isCharacterEntry)}
              readOnly={readOnly}
              referenceKeyword={selectedReferenceKeyword}
              onBack={closeCharacterDetailPage}
              onGoToCharacters={goToCharactersPage}
              onViewReferences={openAllReferences}
              onSave={upsertEntry}
              onDelete={deleteEntry}
              currentUser={currentUser}
              isFavorite={isEntryFavorite(selectedCharacterEntry)}
              onToggleFavorite={() => toggleFavoriteById("entry", selectedCharacterEntry.id)}
              focusedAssignment={focusedAssignment}
              onOpenArtBinder={!readOnly ? () => openArtBinder({ kind: "character", subjectId: selectedCharacterEntry.id }) : undefined}
              openToolVaultRequestNonce={characterToolVaultRequest?.entryId === selectedCharacterEntry.id ? characterToolVaultRequest.nonce : 0}
              storyReferences={visibleStoryReferences}
              storyReferencesLocked={storyReferencesLocked}
              onCreateStoryReference={storyReferencesLocked ? undefined : createLinkedStoryReference}
              onOpenStorySource={openStorySource}
            />
          ) : (
            <>
              {activeView === "dashboard" && (
                <Dashboard
                  database={dashboardDatabase}
                  onNavigate={navigate}
                  onOpenEntry={openEntry}
                  hiddenViewIds={hiddenViewIds}
                />
              )}

              {activeView === "spriteAnimator" && (
                <SpriteSheetAnimatorPage readOnly={readOnly} />
              )}

              {activeView === "storyJourney" && (
                <StoryJourneyPage
                  key={storyJourneyEdition}
                  edition={storyJourneyEdition}
                  onEditionChange={changeStoryJourneyEdition}
                  entries={visibleEntries}
                  dialogueEntries={database.entries}
                  bestiary={database.bestiary || []}
                  worldBuilding={database.worldBuilding}
                  storyReferences={visibleStoryReferences}
                  storyJourney={storyJourneyEdition === "gameScript"
                    ? gameScriptStoryJourney
                    : database.storyJourney || {
                        title: "The Story of Tales of the Tavern",
                        description: "The complete story of Tales of the Tavern in chronological order.",
                        chapters: [],
                        updatedAt: ""
                      }}
                  readOnly={readOnly}
                  canEditStory={canAdministerStory}
                  onOpenEntry={openEntry}
                  onOpenCreature={openBestiaryCreature}
                  onOpenWorldEntry={openWorldBuildingEntry}
                  onSaveEntry={(entry) => upsertEntry(entry, { openDetail: false })}
                  onSaveCreature={upsertCreature}
                  onWorldBuildingChange={updateWorldBuilding}
                  onStoryJourneyChange={storyJourneyEdition === "gameScript" ? updateStoryJourneyGameScript : updateStoryJourney}
                />
              )}

              {activeView === "story" && (
                <StoryPage
                  database={database}
                  entries={visibleEntries}
                  worldBuilding={database.worldBuilding}
                  readOnly={!canAdministerStory}
                  onNavigate={navigate}
                  onOpenEntry={openEntry}
                  onOpenWorldEntry={openWorldBuildingEntry}
                  focusStoryReferenceId={storyReferenceFocusId}
                  onStoryReferenceFocusHandled={() => setStoryReferenceFocusId("")}
                  onSaveStoryReference={saveStoryReference}
                  onCreateStoryReference={createLinkedStoryReference}
                  onRestoreStoryReferenceVersion={restoreStoryReferenceVersion}
                  onSaveGlossaryTerm={saveGlossaryTerm}
                  onOpenStoryTarget={openStoryReferenceTarget}
                  onLinkStoryReferenceToTarget={linkStoryReferenceToTarget}
                  onOpenStorySource={openStorySource}
                  isFavorite={isEntryFavorite}
                  onToggleFavorite={(entry) => toggleFavoriteById("entry", entry.id)}
                />
              )}

              {activeView === "search" && (
                <SearchResults
                  query={committedSearch}
                  referenceQuery={referenceQuery}
                  results={results}
                  onClear={() => {
                    setSearchQuery("");
                    setCommittedSearch("");
                    setReferenceQuery("");
                    setArtVaultDashboardOpen(false);
                    setFavoritesOpen(false);
                    setActiveView("dashboard");
                  }}
                  onOpenEntry={openEntry}
                  isFavorite={isEntryFavorite}
                  onToggleFavorite={(entry) => toggleFavoriteById("entry", entry.id)}
                />
              )}

              {activeView === "timeline" && (
                <TimelineView
                  entries={visibleEntries}
                  onOpenEntry={openEntry}
                />
              )}

              {activeView === "secrets" && (
                <SecretsView
                  entries={visibleEntries}
                  onOpenEntry={openEntry}
                />
              )}

              {activeView === "settings" && (
                <SettingsPage
                  database={database}
                  theme={theme}
                  onDatabaseChange={updateDatabase}
                  onThemeChange={setTheme}
                  currentUser={currentUser}
                  appSyncSettings={appSyncSettings}
                  onAccessUsersChange={updateAccessUsersFromSettings}
                  onAppSyncSettingsChange={updateAppSyncSettings}
                />
              )}

              {activeView === "artDirection" && (
                <ArtDirectionPage
                  database={database}
                  readOnly={readOnly}
                  currentUser={currentUser}
                  onDatabaseChange={updateDatabase}
                />
              )}

              {activeView === "developmentBoard" && (
                <Suspense fallback={<div className="p-8 text-sm text-[var(--muted-ink)]">Opening the Development Board...</div>}>
                  <DevelopmentBoardPage
                    database={database}
                    readOnly={readOnly}
                    currentUser={currentUser}
                    teamMembers={teamMembers}
                    onDatabaseChange={updateDatabase}
                    onOpenLinkedEntity={openDevelopmentBoardLinkedEntity}
                  />
                </Suspense>
              )}

              {activeView === "roadmap" && (
                <RoadmapPage
                  database={database}
                  readOnly={readOnly}
                  currentUser={currentUser}
                  teamMembers={teamMembers}
                  assignments={assignments}
                  onDatabaseChange={updateDatabase}
                  onAssignmentsChange={setAssignments}
                  onOpenArtBinder={!readOnly ? openArtBinder : undefined}
                />
              )}

              {activeView === "gameChanges" && (
                <GameChangesPage entries={visibleEntries} onOpenEntry={openEntry} />
              )}

              {activeView === "combat" && (
                <Suspense fallback={<div className="p-8 text-sm text-[var(--muted-ink)]">Opening Combat...</div>}>
                  <CombatPage
                    combat={database.combat}
                    bestiary={database.bestiary || []}
                    readOnly={readOnly}
                    currentUser={currentUser}
                    focusRoute={focusedAssignment?.targetRoute || ""}
                    onCombatChange={updateCombat}
                    onSaveCreature={upsertCreature}
                  />
                </Suspense>
              )}

              {activeView === "bestiary" && (
                <BestiaryPage
                  creatures={database.bestiary || []}
                  categoryArtVaults={database.bestiaryCategoryVaults || []}
                  readOnly={readOnly}
                  onSaveCreature={upsertCreature}
                  onDeleteCreature={deleteCreature}
                  onSaveCategoryArtVault={upsertBestiaryCategoryArtVault}
                  currentUser={currentUser}
                  selectedCreatureId={selectedBestiaryCreatureId}
                  isCreatureFavorite={isCreatureFavorite}
                  onToggleCreatureFavorite={(creature) => toggleFavoriteById("creature", creature.id)}
                  focusedAssignment={focusedAssignment}
                  onBackToPrevious={detailReturnTarget ? closeCharacterDetailPage : undefined}
                  onGoToBestiary={detailReturnTarget ? goToBestiaryPage : undefined}
                  onOpenArtBinder={!readOnly ? (filter) => openArtBinder(filter) : undefined}
                  storyReferences={visibleStoryReferences}
                  storyReferencesLocked={storyReferencesLocked}
                  onCreateStoryReference={storyReferencesLocked ? undefined : createLinkedStoryReference}
                  onOpenStorySource={openStorySource}
                />
              )}

              {(activeView === "food" || activeView === "ingredients" || activeView === "recipes") && (
                <PantryPage
                  entries={visibleEntries}
                  bestiary={database.bestiary || []}
                  initialTab={activeView === "recipes" ? "meals" : "pantry"}
                  readOnly={readOnly}
                  onOpenEntry={openEntry}
                  onOpenCreature={openBestiaryCreature}
                  onSaveEntry={(entry) => upsertEntry(entry, { openDetail: false })}
                />
              )}

              {activeView === "world" && (
                <WorldBuildingPage
                  worldBuilding={database.worldBuilding}
                  loreEntries={visibleEntries}
                  bestiary={database.bestiary || []}
                  readOnly={readOnly}
                  onWorldBuildingChange={updateWorldBuilding}
                  onOpenEntry={openEntry}
                  onOpenCreature={openBestiaryCreature}
                  focusedAssignment={focusedAssignment}
                  focusTarget={worldBuildingFocus}
                  storyReferences={visibleStoryReferences}
                  storyReferencesLocked={storyReferencesLocked}
                  onCreateStoryReference={storyReferencesLocked ? undefined : createLinkedStoryReference}
                  onOpenStorySource={openStorySource}
                />
              )}

              {!["dashboard", "storyJourney", "story", "spriteAnimator", "search", "timeline", "secrets", "settings", "bestiary", "world", "food", "ingredients", "recipes", "artVault", "artDirection", "developmentBoard", "roadmap", "combat", "gameChanges"].includes(activeView) && (
                <HubPage
                  view={activeConfig}
                  entries={viewEntries}
                  readOnly={readOnly}
                  onNavigate={navigate}
                  onOpenEntry={openEntry}
                  onSaveEntry={upsertEntry}
                  isFavorite={isEntryFavorite}
                  onToggleFavorite={(entry) => toggleFavoriteById("entry", entry.id)}
                />
              )}
            </>
          )}

          </div>
          )}
          </AssignmentProvider>
        </main>

        {!assignmentShareMode && canUseTavernScribe && (
          <AssistantPanel
            database={database}
            onDatabaseChange={updateDatabase}
            open={tavernScribeOpen}
            onOpenChange={setTavernScribeOpen}
            showLauncher={false}
            onOpenChangedTarget={openScribeChangedTarget}
          />
        )}

        {!assignmentShareMode && !LIVE_TEAM_SYNC && pushReviewOpen && (
          <SyncPublishModal
            changes={publishChanges}
            publishing={cloudSync.phase === "publishing"}
            pulling={pullingLatest}
            message={pushMessage || cloudSync.message}
            onClose={() => setPushReviewOpen(false)}
            onPublish={publishSelectedChanges}
            onPullLatest={pullLatestTeamVersion}
          />
        )}

        {!assignmentShareMode && syncConflictReview && (
          <SyncConflictModal
            conflicts={syncConflictReview.conflicts}
            onUseTeam={() => resolveSyncConflicts("team")}
            onKeepMine={() => resolveSyncConflicts("mine")}
            onClose={() => setSyncConflictReview(null)}
          />
        )}

        {!assignmentShareMode && adminBaselineReview && (
          <AdminBaselineModal
            review={adminBaselineReview}
            saving={adminBaselineSaving}
            message={cloudSync.message}
            onUseAdminCopy={centralizeAdminBaseline}
            onUseTeamBaseline={useTeamBaselineHere}
          />
        )}

        {!assignmentShareMode && lockedAccessNotice && (
          <LockedAccessModal
            notice={lockedAccessNotice}
            onClose={() => setLockedAccessNotice(null)}
          />
        )}

        <GoogleSessionGuard
          currentUser={currentUser}
          open={!remoteDisabled && appSessionStatus === "needsAuth"}
          onCredential={reconnectGoogleSession}
        />

        {!assignmentShareMode && selectedEntry && !selectedCharacterEntry && (
          <EntryModal
            entry={selectedEntry}
            readOnly={readOnly}
            referenceKeyword={selectedReferenceKeyword}
            onClose={() => setSelectedEntry(null)}
            onViewReferences={openAllReferences}
            onSave={upsertEntry}
            onDuplicate={duplicateEntry}
            onDelete={deleteEntry}
            currentUser={currentUser}
            isFavorite={isEntryFavorite(selectedEntry)}
            onToggleFavorite={() => toggleFavoriteById("entry", selectedEntry.id)}
            storyReferences={visibleStoryReferences}
            storyReferencesLocked={storyReferencesLocked}
            onCreateStoryReference={storyReferencesLocked ? undefined : createLinkedStoryReference}
            onOpenStorySource={openStorySource}
          />
        )}

        {!assignmentShareMode && keywordPopup && (
          <KeywordReferencePopup
            keyword={keywordPopup}
            entries={visibleEntries}
            onClose={() => setKeywordPopup("")}
            onOpenEntry={openEntryFromKeywordPopup}
            onViewAllReferences={openAllReferences}
          />
        )}
      </div>
      </GameChangesProvider>
      </RealtimeCollaborationContext.Provider>
      </LoreKeywordProvider>
      <WorkshopModeBadge />
    </div>
  );
}

function isCharacterEntry(entry: LoreEntry) {
  return /character/i.test(entry.category) || /character/i.test(entry.type);
}

function expandHiddenViewIds(hiddenViewIds: ActiveView[]) {
  const expanded = new Set<ActiveView>(hiddenViewIds);
  if (expanded.has("food")) {
    expanded.add("ingredients");
    expanded.add("recipes");
    expanded.add("items");
  }
  if (expanded.has("storyJourney")) {
    expanded.add("story");
    expanded.add("storyJourney");
    expanded.add("timeline");
    expanded.add("secrets");
    expanded.add("factions");
  }
  if (expanded.has("bestiary")) {
    expanded.add("enemies");
  }
  return [...expanded];
}

function viewLabelForId(view: ActiveView) {
  if (view === "dashboard") return "Dashboard";
  if (view === "search") return "Search";
  if (view === "settings") return "Settings";
  return allViews.find((item) => item.id === view)?.label || view.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase());
}

function latestSyncDate(left = "", right = "") {
  if (!left) return right;
  if (!right) return left;
  return new Date(left).getTime() >= new Date(right).getTime() ? left : right;
}

function isSyncDateAfter(left = "", right = "") {
  if (!left) return false;
  if (!right) return true;
  return new Date(left).getTime() > new Date(right).getTime();
}

function isAccessRefreshAuthError(error = "") {
  return /google sign-in|secure cookbook session|reconnect google|session (?:has )?expired|token expired|could not be verified/i.test(error);
}

function mergeDraftOntoPublished(
  draftDatabase: LoreDatabase,
  publishedDatabase: LoreDatabase,
  explicitRemovalSet: Set<string>
) {
  const draft = sanitizeDatabaseForPersistence(draftDatabase);
  const published = sanitizeDatabaseForPersistence(publishedDatabase);
  let privateCount = 0;

  const entries = mergeDraftArray(published.entries || [], draft.entries || [], explicitRemovalSet, (id) => removalChangeId("entry", id));
  const bestiary = mergeDraftArray(published.bestiary || [], draft.bestiary || [], explicitRemovalSet, (id) => removalChangeId("creature", id));
  const bestiaryCategoryVaults = mergeDraftArray(
    published.bestiaryCategoryVaults || [],
    draft.bestiaryCategoryVaults || [],
    explicitRemovalSet,
    (id) => removalChangeId("bestiaryCategoryVault", id)
  );
  privateCount += entries.privateCount + bestiary.privateCount + bestiaryCategoryVaults.privateCount;

  const worldBuilding = { ...published.worldBuilding };
  const worldCategories = new Set([
    ...Object.keys(published.worldBuilding || {}),
    ...Object.keys(draft.worldBuilding || {})
  ]);
  worldCategories.forEach((category) => {
    const key = category as keyof LoreDatabase["worldBuilding"];
    const merged = mergeDraftArray(
      published.worldBuilding?.[key] || [],
      draft.worldBuilding?.[key] || [],
      explicitRemovalSet,
      (id) => removalChangeId("worldEntry", id, String(category))
    ) as { items: LoreDatabase["worldBuilding"][typeof key]; privateCount: number };
    worldBuilding[key] = merged.items;
    privateCount += merged.privateCount;
  });

  const storyJourney = draft.storyJourney && (
    !published.storyJourney ||
    isSyncDateAfter(draft.storyJourney.updatedAt, published.storyJourney.updatedAt) ||
    !sameValue(draft.storyJourney, published.storyJourney)
  ) ? draft.storyJourney : published.storyJourney;
  const storyJourneyGameScript = draft.storyJourneyGameScript && (
    !published.storyJourneyGameScript ||
    isSyncDateAfter(draft.storyJourneyGameScript.updatedAt, published.storyJourneyGameScript.updatedAt) ||
    !sameValue(draft.storyJourneyGameScript, published.storyJourneyGameScript)
  ) ? draft.storyJourneyGameScript : published.storyJourneyGameScript;

  return {
    database: migrateDatabase({
      ...published,
      entries: entries.items,
      bestiary: bestiary.items,
      bestiaryCategoryVaults: bestiaryCategoryVaults.items,
      worldBuilding,
      storyJourney,
      storyJourneyGameScript
    }),
    privateCount
  };
}

function mergeIncomingTeamDatabase(
  localDatabase: LoreDatabase,
  previousPublishedDatabase: LoreDatabase,
  nextPublishedDatabase: LoreDatabase,
  explicitRemovalSet: Set<string>
) {
  const local = sanitizeDatabaseForPersistence(localDatabase);
  const previous = sanitizeDatabaseForPersistence(previousPublishedDatabase);
  const next = sanitizeDatabaseForPersistence(nextPublishedDatabase);
  const conflicts: IncomingSyncConflict[] = [];
  let appliedCount = 0;

  const entries = mergeIncomingArray(local.entries || [], previous.entries || [], next.entries || [], explicitRemovalSet, entryConflict);
  const bestiary = mergeIncomingArray(local.bestiary || [], previous.bestiary || [], next.bestiary || [], explicitRemovalSet, creatureConflict);
  const bestiaryCategoryVaults = mergeIncomingArray(
    local.bestiaryCategoryVaults || [],
    previous.bestiaryCategoryVaults || [],
    next.bestiaryCategoryVaults || [],
    explicitRemovalSet,
    vaultConflict
  );
  appliedCount += entries.appliedCount + bestiary.appliedCount + bestiaryCategoryVaults.appliedCount;
  conflicts.push(...entries.conflicts, ...bestiary.conflicts, ...bestiaryCategoryVaults.conflicts);

  const worldBuilding = { ...local.worldBuilding };
  const worldCategories = new Set([
    ...Object.keys(local.worldBuilding || {}),
    ...Object.keys(previous.worldBuilding || {}),
    ...Object.keys(next.worldBuilding || {})
  ]);
  worldCategories.forEach((category) => {
    const key = category as keyof LoreDatabase["worldBuilding"];
    const merged = mergeIncomingArray(
      local.worldBuilding?.[key] || [],
      previous.worldBuilding?.[key] || [],
      next.worldBuilding?.[key] || [],
      explicitRemovalSet,
      (item) => worldConflict(item, String(category))
    ) as {
      items: LoreDatabase["worldBuilding"][typeof key];
      conflicts: IncomingSyncConflict[];
      appliedCount: number;
    };
    worldBuilding[key] = merged.items;
    appliedCount += merged.appliedCount;
    conflicts.push(...merged.conflicts);
  });

  const teamStoryChanged = !sameValue(next.storyJourney, previous.storyJourney);
  const localStoryChanged = !sameValue(local.storyJourney, previous.storyJourney);
  let storyJourney = local.storyJourney;
  if (teamStoryChanged && (!localStoryChanged || isSyncDateAfter(next.storyJourney?.updatedAt, local.storyJourney?.updatedAt))) {
    storyJourney = next.storyJourney;
    if (!sameValue(local.storyJourney, next.storyJourney)) appliedCount += 1;
  }

  // The Game Script journal follows the same rule as the original: the team's copy wins when this account has not
  // changed it, or when the team's change is the newer one.
  const teamGameScriptChanged = !sameValue(next.storyJourneyGameScript, previous.storyJourneyGameScript);
  const localGameScriptChanged = !sameValue(local.storyJourneyGameScript, previous.storyJourneyGameScript);
  let storyJourneyGameScript = local.storyJourneyGameScript;
  if (teamGameScriptChanged && (!localGameScriptChanged || isSyncDateAfter(next.storyJourneyGameScript?.updatedAt, local.storyJourneyGameScript?.updatedAt))) {
    storyJourneyGameScript = next.storyJourneyGameScript;
    if (!sameValue(local.storyJourneyGameScript, next.storyJourneyGameScript)) appliedCount += 1;
  }

  const brandingChangedByTeam = !sameValue(next.branding, previous.branding);
  const brandingChangedLocally = !sameValue(local.branding, previous.branding);
  const branding = brandingChangedByTeam && !brandingChangedLocally ? next.branding : local.branding;
  if (brandingChangedByTeam && !brandingChangedLocally && !sameValue(local.branding, next.branding)) appliedCount += 1;
  if (brandingChangedByTeam && brandingChangedLocally && !sameValue(local.branding, next.branding)) {
    conflicts.push({
      id: "branding:studio",
      kind: "branding",
      title: "STL Productionz Branding",
      moduleLabel: "Branding",
      summary: "Both your account and the team version changed the studio branding."
    });
  }

  const database = migrateDatabase({
    ...local,
    entries: entries.items,
    bestiary: bestiary.items,
    bestiaryCategoryVaults: bestiaryCategoryVaults.items,
    worldBuilding,
    storyJourney,
    storyJourneyGameScript,
    branding
  });

  return {
    database,
    conflicts,
    appliedCount,
    changed: databaseSyncHash(database) !== databaseSyncHash(local)
  };
}

function mergeDraftArray<T extends { id: string }>(
  publishedItems: T[],
  draftItems: T[],
  explicitRemovalSet: Set<string>,
  removalIdFor: (id: string) => string
) {
  const draftById = new Map(draftItems.map((item) => [item.id, item] as const));
  const publishedIds = new Set(publishedItems.map((item) => item.id));
  const items: T[] = [];
  let privateCount = 0;

  publishedItems.forEach((publishedItem) => {
    const draftItem = draftById.get(publishedItem.id);
    if (explicitRemovalSet.has(removalIdFor(publishedItem.id))) {
      privateCount += 1;
      return;
    }
    if (draftItem && isDraftItemNewer(draftItem, publishedItem) && !sameValue(draftItem, publishedItem)) {
      items.push(draftItem);
      privateCount += 1;
      return;
    }
    items.push(publishedItem);
  });

  draftItems.forEach((draftItem) => {
    if (publishedIds.has(draftItem.id)) return;
    items.unshift(draftItem);
    privateCount += 1;
  });

  return { items, privateCount };
}

function mergeIncomingArray<T extends { id: string }>(
  localItems: T[],
  previousItems: T[],
  nextItems: T[],
  explicitRemovalSet: Set<string>,
  describeConflict: (item: T) => IncomingSyncConflict
) {
  const localById = new Map(localItems.map((item) => [item.id, item] as const));
  const previousById = new Map(previousItems.map((item) => [item.id, item] as const));
  const nextById = new Map(nextItems.map((item) => [item.id, item] as const));
  const items: T[] = [];
  const conflicts: IncomingSyncConflict[] = [];
  const seen = new Set<string>();
  let appliedCount = 0;

  nextItems.forEach((nextItem) => {
    const localItem = localById.get(nextItem.id);
    const previousItem = previousById.get(nextItem.id);
    const teamChanged = !previousItem || !sameValue(nextItem, previousItem);
    const localChanged = Boolean(localItem && previousItem && !sameValue(localItem, previousItem));
    const removalId = removalIdFromConflict(describeConflict(nextItem));
    seen.add(nextItem.id);

    if (!localItem) {
      if (explicitRemovalSet.has(removalId) && previousItem) {
        if (teamChanged) conflicts.push(describeConflict(nextItem));
        return;
      }
      items.push(nextItem);
      if (teamChanged) appliedCount += 1;
      return;
    }

    if (teamChanged && localChanged && !sameValue(localItem, nextItem)) {
      items.push(localItem);
      conflicts.push(describeConflict(nextItem));
      return;
    }

    if (teamChanged && !sameValue(localItem, nextItem)) {
      items.push(nextItem);
      appliedCount += 1;
      return;
    }

    items.push(localItem);
  });

  localItems.forEach((localItem) => {
    if (seen.has(localItem.id)) return;
    const previousItem = previousById.get(localItem.id);
    if (!previousItem) {
      items.push(localItem);
      return;
    }
    if (!nextById.has(localItem.id) && !sameValue(localItem, previousItem)) {
      items.push(localItem);
      conflicts.push(describeConflict(localItem));
      return;
    }
    if (!nextById.has(localItem.id)) appliedCount += 1;
  });

  return { items, conflicts, appliedCount };
}

function applyTeamConflictChoices(
  localDatabase: LoreDatabase,
  teamDatabase: LoreDatabase,
  conflicts: IncomingSyncConflict[]
) {
  let next = sanitizeDatabaseForPersistence(localDatabase);
  const team = sanitizeDatabaseForPersistence(teamDatabase);
  conflicts.forEach((conflict) => {
    if (conflict.kind === "entry" && conflict.entryId) {
      next = { ...next, entries: applyTeamArrayChoice(next.entries || [], team.entries || [], conflict.entryId) };
    }
    if (conflict.kind === "creature" && conflict.creatureId) {
      next = { ...next, bestiary: applyTeamArrayChoice(next.bestiary || [], team.bestiary || [], conflict.creatureId) };
    }
    if (conflict.kind === "bestiaryCategoryVault" && conflict.vaultId) {
      next = {
        ...next,
        bestiaryCategoryVaults: applyTeamArrayChoice(
          next.bestiaryCategoryVaults || [],
          team.bestiaryCategoryVaults || [],
          conflict.vaultId
        )
      };
    }
    if (conflict.kind === "worldEntry" && conflict.worldCategory && conflict.worldEntryId) {
      const category = conflict.worldCategory as keyof LoreDatabase["worldBuilding"];
      next = {
        ...next,
        worldBuilding: {
          ...next.worldBuilding,
          [category]: applyTeamArrayChoice(
            next.worldBuilding?.[category] || [],
            team.worldBuilding?.[category] || [],
            conflict.worldEntryId
          ) as LoreDatabase["worldBuilding"][typeof category]
        }
      };
    }
    if (conflict.kind === "branding") {
      next = { ...next, branding: team.branding };
    }
  });
  return migrateDatabase(next);
}

function applyTeamArrayChoice<T extends { id: string }>(localItems: T[], teamItems: T[], id: string) {
  const teamItem = teamItems.find((item) => item.id === id);
  if (!teamItem) return localItems.filter((item) => item.id !== id);
  return localItems.some((item) => item.id === id)
    ? localItems.map((item) => item.id === id ? teamItem : item)
    : [teamItem, ...localItems];
}

function entryConflict(entry: LoreEntry): IncomingSyncConflict {
  return {
    id: `entry:${entry.id}`,
    kind: "entry",
    title: entry.title || "Untitled Entry",
    moduleLabel: entry.category || "Lore Entry",
    summary: `${entry.category || "Entry"} / ${entry.type || "Module"}`,
    entryId: entry.id
  };
}

function creatureConflict(creature: BestiaryCreature): IncomingSyncConflict {
  return {
    id: `creature:${creature.id}`,
    kind: "creature",
    title: creature.name || "Untitled Creature",
    moduleLabel: "Bestiary",
    summary: `${creature.category || "Creature"} / ${creature.type || "Bestiary"}`,
    creatureId: creature.id
  };
}

function vaultConflict(vault: BestiaryCategoryArtVault): IncomingSyncConflict {
  return {
    id: `bestiaryCategoryVault:${vault.id}`,
    kind: "bestiaryCategoryVault",
    title: vault.title || vault.categoryName || "Untitled Art Binder",
    moduleLabel: "Art Binder",
    summary: `Bestiary art category / ${vault.categoryName || "Category"}`,
    vaultId: vault.id
  };
}

function worldConflict(entry: { id: string; title?: string; type?: string; tags?: string[] }, category: string): IncomingSyncConflict {
  return {
    id: `worldEntry:${category}:${entry.id}`,
    kind: "worldEntry",
    title: entry.title || "Untitled World Entry",
    moduleLabel: `World Building / ${category}`,
    summary: `${entry.type || "World entry"} / ${entry.tags?.slice(0, 3).join(", ") || "No tags"}`,
    worldCategory: category,
    worldEntryId: entry.id
  };
}

function conflictToRemovalId(conflict: IncomingSyncConflict) {
  if (conflict.kind === "entry" && conflict.entryId) return removalChangeId("entry", conflict.entryId);
  if (conflict.kind === "creature" && conflict.creatureId) return removalChangeId("creature", conflict.creatureId);
  if (conflict.kind === "bestiaryCategoryVault" && conflict.vaultId) return removalChangeId("bestiaryCategoryVault", conflict.vaultId);
  if (conflict.kind === "worldEntry" && conflict.worldCategory && conflict.worldEntryId) {
    return removalChangeId("worldEntry", conflict.worldEntryId, String(conflict.worldCategory));
  }
  return conflict.id;
}

function removalIdFromConflict(conflict: IncomingSyncConflict) {
  return conflictToRemovalId(conflict);
}

function removalChangeId(kind: PublishChangeKind, id: string, worldCategory = "") {
  if (kind === "worldEntry") return `worldEntry:${worldCategory}:${id}:removed`;
  return `${kind}:${id}:removed`;
}

function isDraftItemNewer(left: unknown, right: unknown) {
  const leftTime = itemUpdatedTime(left);
  const rightTime = itemUpdatedTime(right);
  return Boolean(leftTime && (!rightTime || leftTime > rightTime));
}

function itemUpdatedTime(value: unknown) {
  if (!value || typeof value !== "object") return 0;
  const record = value as { updatedAt?: unknown; lastUpdatedAt?: unknown; dateAdded?: unknown; createdAt?: unknown };
  const raw = record.updatedAt || record.lastUpdatedAt || record.dateAdded || record.createdAt;
  if (typeof raw !== "string") return 0;
  const time = new Date(raw).getTime();
  return Number.isFinite(time) ? time : 0;
}

function sameValue(left: unknown, right: unknown) {
  return stableString(left) === stableString(right);
}

function stableString(value: unknown) {
  return JSON.stringify(value);
}

function baselineSummary(database: LoreDatabase) {
  const worldCount = Object.values(database.worldBuilding || {}).reduce(
    (total, entries) => total + (entries?.length || 0),
    0
  );
  const characterCount = (database.entries || []).filter(isCharacterEntry).length;
  const artBinderCount =
    (database.entries || []).reduce((total, entry) => total + (entry.artVault?.sections?.length || 0), 0) +
    (database.bestiary || []).reduce((total, creature) => total + (creature.artVault?.sections?.length || 0), 0) +
    (database.bestiaryCategoryVaults || []).reduce((total, vault) => total + (vault.artVault?.sections?.length || 0), 0);

  return {
    loreEntries: database.entries?.length || 0,
    characters: characterCount,
    bestiary: database.bestiary?.length || 0,
    world: worldCount,
    artBinder: artBinderCount
  };
}

function loadExplicitRemovalIds() {
  try {
    const raw = localStorage.getItem(EXPLICIT_REMOVALS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function saveExplicitRemovalIds(ids: string[]) {
  try {
    localStorage.setItem(EXPLICIT_REMOVALS_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Explicit removals only affect the push review; the app can keep working without this cache.
  }
}

function loadPendingTeamChange() {
  try {
    const raw = localStorage.getItem(PENDING_TEAM_CHANGE_KEY);
    const parsed = raw ? JSON.parse(raw) as { hash?: unknown; updatedAt?: unknown } : {};
    return {
      hash: typeof parsed.hash === "string" ? parsed.hash : "",
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : ""
    };
  } catch {
    return { hash: "", updatedAt: "" };
  }
}

function isPendingTeamChangeFresh(pending: { hash: string; updatedAt: string }) {
  if (!pending.hash || !pending.updatedAt) return false;
  const updatedAt = Date.parse(pending.updatedAt);
  if (!Number.isFinite(updatedAt)) return false;
  return Date.now() - updatedAt <= PENDING_TEAM_CHANGE_MAX_AGE_MS;
}

function getFreshPendingTeamChange() {
  const pending = loadPendingTeamChange();
  if (!pending.hash || isPendingTeamChangeFresh(pending)) return pending;
  clearPendingTeamChange(pending.hash);
  return { hash: "", updatedAt: "" };
}

function savePendingTeamChange(database: LoreDatabase) {
  const pending = {
    hash: databaseSyncHash(database),
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(PENDING_TEAM_CHANGE_KEY, JSON.stringify(pending));
  } catch {
    // The local database itself is still saved separately; this marker only protects refresh/load decisions.
  }
  return pending;
}

function clearPendingTeamChange(savedHash = "") {
  try {
    const pending = loadPendingTeamChange();
    if (!pending.hash || !savedHash || pending.hash === savedHash) {
      localStorage.removeItem(PENDING_TEAM_CHANGE_KEY);
    }
  } catch {
    // Clearing this marker is best-effort.
  }
}

type AssignmentSyncBundle = Pick<LoreDatabase, "assignments" | "teamMembers" | "userProfiles" | "questCategories">;

function assignmentBundleFromDatabase(database: LoreDatabase): AssignmentSyncBundle {
  return {
    assignments: database.assignments || [],
    teamMembers: database.teamMembers || [],
    userProfiles: database.userProfiles || [],
    questCategories: database.questCategories || []
  };
}

function assignmentBundleHash(bundle: AssignmentSyncBundle) {
  return JSON.stringify(bundle);
}

function LockedAccessModal({
  notice,
  onClose
}: {
  notice: { title: string; message: string };
  onClose: () => void;
}) {
  return (
    <div className="sync-conflict-backdrop">
      <section className="sync-conflict-modal locked-access-modal" role="dialog" aria-modal="true" aria-labelledby="locked-access-title">
        <header>
          <div className="sync-conflict-icon">
            <Icon name="ShieldAlert" className="h-5 w-5" />
          </div>
          <div>
            <p>Locked Section</p>
            <h2 id="locked-access-title" className="font-display">{notice.title}</h2>
          </div>
          <button className="sync-publish-icon-button" onClick={onClose} title="Close">
            <Icon name="X" className="h-5 w-5" />
          </button>
        </header>
        <div className="sync-conflict-body">
          <p>{notice.message}</p>
        </div>
        <footer>
          <button className="button-frame rounded px-4 py-2" onClick={onClose}>Got it</button>
        </footer>
      </section>
    </div>
  );
}

function SyncConflictModal({
  conflicts,
  onUseTeam,
  onKeepMine,
  onClose
}: {
  conflicts: IncomingSyncConflict[];
  onUseTeam: () => void;
  onKeepMine: () => void;
  onClose: () => void;
}) {
  return (
    <div className="sync-conflict-backdrop">
      <section className="sync-conflict-modal" role="dialog" aria-modal="true" aria-labelledby="sync-conflict-title">
        <header>
          <div className="sync-conflict-icon">
            <Icon name="ShieldAlert" className="h-5 w-5" />
          </div>
          <div>
            <p>Team Sync Conflict</p>
            <h2 id="sync-conflict-title" className="font-display">Choose Which Version Wins</h2>
          </div>
          <button className="sync-publish-icon-button" onClick={onClose} title="Review later">
            <Icon name="X" className="h-5 w-5" />
          </button>
        </header>
        <div className="sync-conflict-body entry-scroll">
          <p>
            The latest team push was loaded where it did not overlap. These modules were changed in both places.
          </p>
          {conflicts.map((conflict) => (
            <article key={conflict.id} className="sync-conflict-row">
              <strong>{conflict.title}</strong>
              <span>{conflict.moduleLabel}</span>
              <small>{conflict.summary}</small>
            </article>
          ))}
        </div>
        <footer>
          <button className="tab-frame rounded px-4 py-2" onClick={onKeepMine}>Keep My Version</button>
          <button className="button-frame rounded px-4 py-2" onClick={onUseTeam}>Use Team Version</button>
        </footer>
      </section>
    </div>
  );
}

function AdminBaselineModal({
  review,
  saving,
  message,
  onUseAdminCopy,
  onUseTeamBaseline
}: {
  review: AdminBaselineReview;
  saving: boolean;
  message: string;
  onUseAdminCopy: () => void;
  onUseTeamBaseline: () => void;
}) {
  const adminSummary = baselineSummary(review.localDatabase);
  const teamSummary = baselineSummary(review.teamDatabase);

  return (
    <div className="sync-conflict-backdrop">
      <section className="sync-conflict-modal" role="dialog" aria-modal="true" aria-labelledby="admin-baseline-title">
        <header>
          <div className="sync-conflict-icon">
            <Icon name="Database" className="h-5 w-5" />
          </div>
          <div>
            <p>Admin Baseline</p>
            <h2 id="admin-baseline-title" className="font-display">Choose The Team Source</h2>
          </div>
        </header>
        <div className="sync-conflict-body entry-scroll">
          <p>
            This admin browser has a different cook book than the published team version. Choose the admin copy to make
            it the shared baseline for every account, or keep the current team baseline in this browser.
          </p>
          <div className="sync-conflict-row">
            <strong>Admin browser copy</strong>
            <span>{adminSummary.loreEntries} lore entries / {adminSummary.characters} characters / {adminSummary.bestiary} bestiary</span>
            <small>{adminSummary.world} world records / {adminSummary.artBinder} art binder sections</small>
          </div>
          <div className="sync-conflict-row">
            <strong>Published team baseline</strong>
            <span>{teamSummary.loreEntries} lore entries / {teamSummary.characters} characters / {teamSummary.bestiary} bestiary</span>
            <small>
              {teamSummary.world} world records / {teamSummary.artBinder} art binder sections
              {review.teamUpdatedAt ? ` / saved ${new Date(review.teamUpdatedAt).toLocaleString()}` : ""}
            </small>
          </div>
        </div>
        {message && <div className="sync-publish-message">{message}</div>}
        <footer>
          <button className="tab-frame rounded px-4 py-2" onClick={onUseTeamBaseline} disabled={saving}>
            Use Team Baseline Here
          </button>
          <button className="button-frame rounded px-4 py-2" onClick={onUseAdminCopy} disabled={saving}>
            {saving ? "Centralizing..." : "Use Admin Copy For Everyone"}
          </button>
        </footer>
      </section>
    </div>
  );
}

function KeywordReferencePopup({
  keyword,
  entries,
  onClose,
  onOpenEntry,
  onViewAllReferences
}: {
  keyword: string;
  entries: LoreEntry[];
  onClose: () => void;
  onOpenEntry: (entry: LoreEntry) => void;
  onViewAllReferences: (keyword: string) => void;
}) {
  const primaryEntry = findPrimaryKeywordEntry(entries, keyword);
  const referenceEntries = orderKeywordReferences(searchEntries(entries, keyword), primaryEntry);
  const previewEntries = referenceEntries.slice(0, 8);

  return (
    <div className="keyword-reference-backdrop">
      <section className="keyword-reference-popup">
        <header className="keyword-reference-header">
          <div>
            <p>Linked lore keyword</p>
            <h2 className="font-display">{keyword}</h2>
          </div>
          <button className="keyword-reference-close" onClick={onClose} title="Close keyword references">
            X
          </button>
        </header>

        <div className="keyword-reference-body entry-scroll">
          {primaryEntry && (
            <article className="keyword-reference-primary">
              <div>
                <p>Main module</p>
                <h3>{primaryEntry.title}</h3>
                <span>{primaryEntry.category} / {primaryEntry.type}</span>
              </div>
              <button onClick={() => onOpenEntry(primaryEntry)}>
                Open Main Module
              </button>
            </article>
          )}

          <div className="keyword-reference-list">
            {previewEntries.map((entry) => (
              <article key={entry.id} className="keyword-reference-card">
                <div className="keyword-reference-thumb">
                  {entry.media.iconImage || entry.media.mainImage || entry.media.characterPortrait ? (
                    <DriveAwareImage src={entry.media.iconImage || entry.media.mainImage || entry.media.characterPortrait || ""} alt="" />
                  ) : (
                    <span>{entry.title.slice(0, 1)}</span>
                  )}
                </div>
                <div>
                  <p>{entry.category} / {entry.type}</p>
                  <h3>{entry.title}</h3>
                  <span>{richTextToPlainText(entry.summary || entry.publicDescription || entry.internalLore || "No summary yet.")}</span>
                </div>
                <button onClick={() => onOpenEntry(entry)}>
                  Open
                </button>
              </article>
            ))}
          </div>

          {!referenceEntries.length && (
            <div className="keyword-reference-empty">
              No modules reference this keyword yet.
            </div>
          )}
        </div>

        <footer className="keyword-reference-footer">
          <button onClick={onClose}>Stay Here</button>
          <button className="button-frame" onClick={() => onViewAllReferences(keyword)}>
            View Full References Page
          </button>
        </footer>
      </section>
    </div>
  );
}

function orderKeywordReferences(results: LoreEntry[], primaryEntry: LoreEntry | null) {
  if (!primaryEntry) return results;
  return [
    primaryEntry,
    ...results.filter((entry) => entry.id !== primaryEntry.id)
  ];
}

function findPrimaryKeywordEntry(entries: LoreEntry[], keyword: string) {
  const normalizedKeyword = normalizeKeyword(keyword);
  if (!normalizedKeyword) return null;

  return (
    entries.find((entry) =>
      getEntryKeywordAliases(entry).some((alias) => normalizeKeyword(alias) === normalizedKeyword)
    ) || null
  );
}

function getEntryKeywordAliases(entry: LoreEntry) {
  const aliases = [
    entry.title,
    entry.title.replace(/^Secret:\s*/i, ""),
    entry.title.replace(/^Public\s+/i, ""),
    ...entry.title.split(/\s*\/\s*/)
  ];

  return aliases.filter(Boolean);
}

function normalizeKeyword(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function assignmentIdsFromLocation() {
  const raw = new URLSearchParams(window.location.search).get("assignment") || "";
  return [...new Set(raw.split(",").map((value) => value.trim()).filter(Boolean))];
}

function selectEntriesForView(entries: LoreEntry[], view: ActiveView) {
  if (view === "recipes") {
    return entries.filter((entry) => /recipe|meal|menu|dish|broth|tonic|ale|drink|consumable|food magic|food item/i.test(entry.type));
  }
  if (view === "ingredients") {
    return entries.filter((entry) => /ingredient|drop|substitute/i.test(entry.type));
  }
  if (view === "items") {
    return entries.filter((entry) => /item|artifact|tool|collectible/i.test(entry.type));
  }
  if (view === "enemies") {
    return entries.filter((entry) => entry.category === "Enemies & Creatures");
  }
  if (view === "factions") {
    return entries.filter((entry) => /Faction|Culture|Cult/i.test(entry.type));
  }

  const config = allViews.find((item) => item.id === view);
  if (config?.category) {
    return entries.filter((entry) => entry.category === config.category);
  }
  return entries;
}

function categoryForView(view: ActiveView) {
  const config = allViews.find((item) => item.id === view);
  if (config?.category) return config.category;
  if (view === "enemies") return "Enemies & Creatures";
  if (view === "recipes" || view === "ingredients" || view === "items") return "Food & Inventory";
  if (view === "timeline" || view === "secrets" || view === "factions") return "Story";
  return "Story";
}

function categoryToView(category: string): ActiveView {
  if (category === "Characters") return "characters";
  if (category === "Enemies & Creatures") return "bestiary";
  if (category === "Food & Inventory") return "food";
  if (category === "Marketing") return "marketing";
  return allViews.find((item) => item.category === category)?.id || "search";
}

function normalizeArtBinderKind(value: string): ArtBinderKind {
  if (value === "character" || value === "bestiary" || value === "environment" || value === "pantry") return value;
  return "all";
}

function scrollToAssignmentModule(moduleId: string) {
  const selector = `[data-module-id="${CSS.escape(moduleId)}"]`;
  const element = document.querySelector(selector);
  if (!element) return;
  element.scrollIntoView({ behavior: "smooth", block: "center" });
  element.classList.add("assignment-open-flash");
  window.setTimeout(() => element.classList.remove("assignment-open-flash"), 1800);
}

function scrollToRoadmapItem(itemId: string) {
  if (!itemId) return;
  const element = document.getElementById(`roadmap-item-${itemId}`);
  if (!element) return;
  element.scrollIntoView({ behavior: "smooth", block: "center" });
  element.classList.add("assignment-open-flash");
  window.setTimeout(() => element.classList.remove("assignment-open-flash"), 1800);
}
