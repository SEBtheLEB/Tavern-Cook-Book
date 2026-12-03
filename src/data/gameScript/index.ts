// The Game Script journal as written in this folder, built into Story Journey records.
// Pure (no Vite imports): tests/story-journey-game-script.test.ts builds and checks it in node.
//
//   history.ts       Before the game: eight chapters of history, told the way the world tells it
//   actOne.ts        Act I: fifteen main quests, in play order
//   sideJobs.ts      Act I: eleven side jobs, shelved after the main quests
//   actsAhead.ts     Acts II and III: direction to write toward
//   guideWriting.ts  World Guide: Writers' Room, Quests, Lore & Secrets
//   guideCast.ts     World Guide: character voice sheets
//   guideWorld.ts    World Guide: peoples, places, factions, magic, creatures
//   format.ts        the small Markdown these files are written in, and the builders

import { actOneChapters } from "./actOne";
import { actsAheadChapters } from "./actsAhead";
import { buildScriptChapters, buildScriptGuideCollections, GAME_SCRIPT_STAMP } from "./format";
import { charactersCollection } from "./guideCast";
import { creaturesCollection, factionsCollection, magicCollection, peoplesCollection, placesCollection } from "./guideWorld";
import { loreCollection, questsCollection, writersRoomCollection } from "./guideWriting";
import { historyChapters } from "./history";
import { sideJobChapters } from "./sideJobs";

export const GAME_SCRIPT_TITLE = "Tales of the Tavern: Game Script";
export const GAME_SCRIPT_DESCRIPTION = "The story written for the game: quests, scenes, what the world shows, and script lines.";
export const GAME_SCRIPT_UPDATED_AT = GAME_SCRIPT_STAMP;

export const GAME_SCRIPT_SOURCE_CHAPTERS = [...historyChapters, ...actOneChapters, ...sideJobChapters, ...actsAheadChapters];

export const GAME_SCRIPT_SOURCE_GUIDE = [
  writersRoomCollection,
  charactersCollection,
  peoplesCollection,
  placesCollection,
  factionsCollection,
  magicCollection,
  creaturesCollection,
  questsCollection,
  loreCollection
];

export const GAME_SCRIPT_CHAPTERS = buildScriptChapters(GAME_SCRIPT_SOURCE_CHAPTERS);
export const GAME_SCRIPT_GUIDE_COLLECTIONS = buildScriptGuideCollections(GAME_SCRIPT_SOURCE_GUIDE);
