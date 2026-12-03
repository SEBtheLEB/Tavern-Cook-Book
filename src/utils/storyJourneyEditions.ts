// The Story Journey holds two journals of the same story. "Original" is the story as first written, as prose.
// "Game Script" is the same story rewritten for the game: quests, scenes, what the world shows, and script lines.
// Each journal has its own chapters and its own World Guide. Pure helpers only, so node can test them.

export type StoryJourneyEditionId = "original" | "gameScript";

export interface StoryJourneyEditionDefinition {
  id: StoryJourneyEditionId;
  /** The word on the switch. */
  label: string;
  /** One line under the switch that says what this journal is. */
  description: string;
}

export const STORY_JOURNEY_EDITIONS: StoryJourneyEditionDefinition[] = [
  {
    id: "original",
    label: "Original",
    description: "The story as first written, as prose."
  },
  {
    id: "gameScript",
    label: "Game Script",
    description: "The same story written for the game: quests, scenes, what the world shows, and script lines."
  }
];

export const STORY_JOURNEY_EDITION_KEY = "tavernCookBookStoryJourneyEdition";

export function normalizeStoryJourneyEdition(value: unknown): StoryJourneyEditionId {
  return value === "gameScript" ? "gameScript" : "original";
}

export function storyJourneyEditionDefinition(id: StoryJourneyEditionId): StoryJourneyEditionDefinition {
  return STORY_JOURNEY_EDITIONS.find((edition) => edition.id === id) || STORY_JOURNEY_EDITIONS[0];
}

/**
 * Where a journal keeps its reader's place (book, chapter, read marks). The original keeps the key it always had,
 * so nobody loses their place; the Game Script has its own, so the two journals never overwrite each other.
 */
export function storyJourneyStateKey(baseKey: string, edition: StoryJourneyEditionId) {
  return edition === "original" ? baseKey : `${baseKey}:${edition}`;
}

export function loadStoryJourneyEdition(): StoryJourneyEditionId {
  try {
    return normalizeStoryJourneyEdition(localStorage.getItem(STORY_JOURNEY_EDITION_KEY));
  } catch {
    return "original";
  }
}

export function saveStoryJourneyEdition(edition: StoryJourneyEditionId) {
  try {
    localStorage.setItem(STORY_JOURNEY_EDITION_KEY, edition);
  } catch {
    // The switch still works for this visit without localStorage.
  }
}

// ---------------------------------------------------------------------------------------------
// Script lines
//
// A paragraph written as  Name: "What they say."  or  Name (how they say it): "What they say."  is a script line.
// The reader draws it as a dialogue bubble for exactly that speaker, instead of guessing who is talking.

export interface StoryScriptLine {
  speakerName: string;
  /** The acting note in brackets, without the brackets. Empty when there is none. */
  direction: string;
  dialogue: string;
}

const SCRIPT_LINE_PATTERN = /^([A-Z][\p{L}\p{N}'’.\- ]{0,38}?)(?:\s*\(([^()]{1,90})\))?\s*:\s*[“"]([\s\S]+)[”"]$/u;

export function parseStoryScriptLine(value: string): StoryScriptLine | null {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  const match = SCRIPT_LINE_PATTERN.exec(text);
  if (!match) return null;
  const speakerName = match[1].trim();
  const dialogue = match[3].trim();
  // A quote mark inside the line means prose such as  He said: "No," and then "Yes."  rather than one spoken line.
  if (!speakerName || !dialogue || /[“”"]/.test(dialogue)) return null;
  return { speakerName, direction: (match[2] || "").trim(), dialogue };
}
