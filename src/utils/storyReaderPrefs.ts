// Personal reading settings for the Story Journey reader. They are kept in this browser only and sit on top of
// the team's shared Reader Appearance (Story Tools), so one reader's text size or theme never changes anyone else's.

import type { StoryJourneyReaderAppearance } from "../types";

export type StoryReaderTheme = "team" | "night" | "sepia" | "paper";
export type StoryReaderWidth = "narrow" | "team" | "wide";

export interface StoryReaderPrefs {
  theme: StoryReaderTheme;
  /** Pixels added to the team's body text size. */
  textSizeOffset: number;
  width: StoryReaderWidth;
}

export const STORY_READER_PREFS_KEY = "tavernCookBookStoryReaderPrefs";
export const STORY_READER_TEXT_OFFSET_MIN = -3;
export const STORY_READER_TEXT_OFFSET_MAX = 8;

export const DEFAULT_STORY_READER_PREFS: StoryReaderPrefs = {
  theme: "team",
  textSizeOffset: 0,
  width: "team"
};

type ThemeColors = Pick<
  StoryJourneyReaderAppearance,
  | "backgroundColor"
  | "chapterIndicatorColor"
  | "sequenceIndicatorColor"
  | "accentColor"
  | "highlightedTextColor"
  | "linkColor"
  | "headingTextColor"
  | "bodyTextColor"
  | "mutedTextColor"
>;

export const STORY_READER_THEMES: Array<{ id: StoryReaderTheme; label: string; description: string; colors?: ThemeColors }> = [
  { id: "team", label: "Default", description: "The look the team set for the Story Journey." },
  {
    id: "night",
    label: "Night",
    description: "Dark page, warm text.",
    colors: {
      backgroundColor: "#020b18",
      chapterIndicatorColor: "#deaa5e",
      sequenceIndicatorColor: "#deaa5e",
      accentColor: "#deaa5e",
      highlightedTextColor: "#deaa5e",
      linkColor: "#deaa5e",
      headingTextColor: "#f3e4ca",
      bodyTextColor: "#e3dbd1",
      mutedTextColor: "#c3bab6"
    }
  },
  {
    id: "sepia",
    label: "Sepia",
    description: "Warm parchment page.",
    colors: {
      backgroundColor: "#f3e9d2",
      chapterIndicatorColor: "#8a5417",
      sequenceIndicatorColor: "#8a5417",
      accentColor: "#8a5417",
      highlightedTextColor: "#7a4310",
      linkColor: "#7a4310",
      headingTextColor: "#33241a",
      bodyTextColor: "#43342a",
      mutedTextColor: "#66574a"
    }
  },
  {
    id: "paper",
    label: "Paper",
    description: "Bright page, dark ink.",
    colors: {
      backgroundColor: "#fbf9f4",
      chapterIndicatorColor: "#7d5216",
      sequenceIndicatorColor: "#7d5216",
      accentColor: "#7d5216",
      highlightedTextColor: "#6f430d",
      linkColor: "#6f430d",
      headingTextColor: "#1e1a15",
      bodyTextColor: "#2c2722",
      mutedTextColor: "#5a534b"
    }
  }
];

const themeIds = new Set<StoryReaderTheme>(STORY_READER_THEMES.map((theme) => theme.id));
const widthValues: Record<Exclude<StoryReaderWidth, "team">, number> = { narrow: 620, wide: 900 };

export function normalizeStoryReaderPrefs(value: unknown): StoryReaderPrefs {
  const source = value && typeof value === "object" ? value as Partial<StoryReaderPrefs> : {};
  const offset = Number(source.textSizeOffset);
  return {
    theme: themeIds.has(source.theme as StoryReaderTheme) ? source.theme as StoryReaderTheme : DEFAULT_STORY_READER_PREFS.theme,
    textSizeOffset: Number.isFinite(offset)
      ? Math.min(STORY_READER_TEXT_OFFSET_MAX, Math.max(STORY_READER_TEXT_OFFSET_MIN, Math.round(offset)))
      : 0,
    width: source.width === "narrow" || source.width === "wide" ? source.width : "team"
  };
}

export function loadStoryReaderPrefs(): StoryReaderPrefs {
  try {
    return normalizeStoryReaderPrefs(JSON.parse(localStorage.getItem(STORY_READER_PREFS_KEY) || "null"));
  } catch {
    return { ...DEFAULT_STORY_READER_PREFS };
  }
}

export function saveStoryReaderPrefs(prefs: StoryReaderPrefs) {
  try {
    localStorage.setItem(STORY_READER_PREFS_KEY, JSON.stringify(normalizeStoryReaderPrefs(prefs)));
  } catch {
    // Reading settings are a convenience; the reader works without localStorage.
  }
}

/** The look this reader sees: the team's appearance with their own theme, text size and column width applied. */
export function applyStoryReaderPrefs(
  appearance: StoryJourneyReaderAppearance,
  prefs: StoryReaderPrefs
): StoryJourneyReaderAppearance {
  const theme = STORY_READER_THEMES.find((item) => item.id === prefs.theme);
  return {
    ...appearance,
    ...(theme?.colors || {}),
    bodyFontSize: Math.min(28, Math.max(13, appearance.bodyFontSize + prefs.textSizeOffset)),
    contentWidth: prefs.width === "team" ? appearance.contentWidth : widthValues[prefs.width]
  };
}

/** Whether a hex colour is light, so the page can pick readable borders and controls. */
export function isLightStoryColor(hex: string) {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || "").trim());
  if (!match) return false;
  const [red, green, blue] = match.slice(1).map((part) => parseInt(part, 16));
  return (red * 299 + green * 587 + blue * 114) / 1000 > 150;
}
