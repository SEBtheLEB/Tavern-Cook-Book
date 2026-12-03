// The Game Script journal that ships with the app. Everyone reads this copy until an editor changes the journal;
// from then on the edited copy is kept with the team's data as LoreDatabase.storyJourneyGameScript.
// The writing lives in ./gameScript.

import type { StoryJourneyData } from "../types";
import { normalizeGameScriptStoryJourneyData } from "../utils/storyJourneyData";
import {
  GAME_SCRIPT_CHAPTERS,
  GAME_SCRIPT_DESCRIPTION,
  GAME_SCRIPT_GUIDE_COLLECTIONS,
  GAME_SCRIPT_TITLE,
  GAME_SCRIPT_UPDATED_AT
} from "./gameScript";

export const GAME_SCRIPT_STORY_JOURNEY: StoryJourneyData = normalizeGameScriptStoryJourneyData({
  title: GAME_SCRIPT_TITLE,
  description: GAME_SCRIPT_DESCRIPTION,
  chapters: GAME_SCRIPT_CHAPTERS,
  guideCollections: GAME_SCRIPT_GUIDE_COLLECTIONS,
  updatedAt: GAME_SCRIPT_UPDATED_AT
});
