import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GAME_SCRIPT_CHAPTERS,
  GAME_SCRIPT_GUIDE_COLLECTIONS,
  GAME_SCRIPT_SOURCE_CHAPTERS
} from "../src/data/gameScript/index.ts";
import { scriptToRichText, slug } from "../src/data/gameScript/format.ts";
import {
  STORY_JOURNEY_EDITIONS,
  normalizeStoryJourneyEdition,
  parseStoryScriptLine,
  storyJourneyStateKey
} from "../src/utils/storyJourneyEditions.ts";

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const paragraphs = (html: string) => Array.from(html.matchAll(/<p>([\s\S]*?)<\/p>/g)).map((match) => plain(match[1]));

test("two journals, and an unknown choice falls back to the original", () => {
  assert.deepEqual(STORY_JOURNEY_EDITIONS.map((edition) => edition.id), ["original", "gameScript"]);
  assert.equal(normalizeStoryJourneyEdition("gameScript"), "gameScript");
  assert.equal(normalizeStoryJourneyEdition("something else"), "original");
  assert.equal(normalizeStoryJourneyEdition(null), "original");
});

test("each journal keeps its own reader place, and the original keeps the key it always had", () => {
  assert.equal(storyJourneyStateKey("place", "original"), "place");
  assert.equal(storyJourneyStateKey("place", "gameScript"), "place:gameScript");
});

test("a script line names its speaker, its acting note and its words", () => {
  assert.deepEqual(parseStoryScriptLine('Tohm: "You are late."'), {
    speakerName: "Tohm",
    direction: "",
    dialogue: "You are late."
  });
  assert.deepEqual(parseStoryScriptLine('Tohm (not turning round): "You are late."'), {
    speakerName: "Tohm",
    direction: "not turning round",
    dialogue: "You are late."
  });
  assert.equal(parseStoryScriptLine("Mur'amar: \"You deserve to rest.\"")?.speakerName, "Mur'amar");
  assert.equal(parseStoryScriptLine('Voice from the gallery: "The Young Flame!"')?.speakerName, "Voice from the gallery");
  assert.equal(parseStoryScriptLine("Bug: \"'Cause that's my cave.\"")?.dialogue, "'Cause that's my cave.");
});

test("prose is not mistaken for a script line", () => {
  assert.equal(parseStoryScriptLine("Gwen knocks. Nothing."), null);
  assert.equal(parseStoryScriptLine('"You are late."'), null);
  assert.equal(parseStoryScriptLine('He said: "No," and then "Yes."'), null);
  assert.equal(parseStoryScriptLine("Tohm: You are late."), null);
  assert.equal(parseStoryScriptLine('the list: "turnips"'), null);
});

test("the small Markdown becomes the rich text the journal stores", () => {
  assert.equal(scriptToRichText("One.\n\nTwo **bold** and *soft*."), "<p>One.</p><p>Two <strong>bold</strong> and <em>soft</em>.</p>");
  assert.equal(scriptToRichText("## Heading\n\n### Label"), "<h3>Heading</h3><h4>Label</h4>");
  assert.equal(scriptToRichText("- one\n- two"), "<ul><li>one</li><li>two</li></ul>");
  assert.equal(scriptToRichText("a < b & c"), "<p>a &lt; b &amp; c</p>");
  assert.equal(scriptToRichText('Tohm: "Hm."'), '<p>Tohm: "Hm."</p>');
  assert.equal(slug("Mur'amar and the Mas'eel"), "muramar-and-the-maseel");
});

test("the Game Script has all four books, in order", () => {
  const scopes = GAME_SCRIPT_CHAPTERS.map((chapter) => chapter.scope);
  assert.deepEqual(Array.from(new Set(scopes)), ["history", "act1", "act2", "act3"]);
  assert.equal(scopes.filter((scope) => scope === "history").length, 8);
  // Act I: fifteen main quests, then eleven side jobs.
  assert.equal(scopes.filter((scope) => scope === "act1").length, 26);
  const actOne = GAME_SCRIPT_CHAPTERS.filter((chapter) => chapter.scope === "act1");
  assert.deepEqual(actOne.map((chapter) => chapter.timelineStartLabel).slice(0, 2), ["Act I · Quest 1", "Act I · Quest 2"]);
  assert.equal(actOne[14].timelineStartLabel, "Act I · Quest 15");
  assert.equal(actOne[15].timelineStartLabel, "Act I · Side job 1");
  assert.equal(actOne[25].timelineStartLabel, "Act I · Side job 11");
  for (const sideJob of actOne.slice(15)) {
    assert.ok(sideJob.id.startsWith("gs-side-"), sideJob.id);
    assert.match(sideJob.subtitle || "", /^Side job · .+ · Opens after /, sideJob.id);
  }
  assert.equal(GAME_SCRIPT_CHAPTERS.length, GAME_SCRIPT_SOURCE_CHAPTERS.length);
});

test("every chapter and beat has an id of its own and something to read", () => {
  const chapterIds = GAME_SCRIPT_CHAPTERS.map((chapter) => chapter.id);
  assert.equal(new Set(chapterIds).size, chapterIds.length);
  const pageIds = GAME_SCRIPT_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.id));
  assert.equal(new Set(pageIds).size, pageIds.length);
  for (const chapter of GAME_SCRIPT_CHAPTERS) {
    assert.ok(chapter.id.startsWith("gs-"), chapter.id);
    assert.ok(chapter.title && chapter.subtitle && plain(chapter.overviewText || "").length > 40, chapter.id);
    assert.ok(chapter.pages.length >= 2, `${chapter.id} has beats`);
    for (const page of chapter.pages) {
      assert.ok(page.title, page.id);
      assert.ok(plain(page.text).length > 120, `${page.id} has a scene`);
      const calloutIds = (page.callouts || []).map((callout) => callout.id);
      assert.equal(new Set(calloutIds).size, calloutIds.length, page.id);
    }
  }
});

test("every Act I quest says what the player learns, and is written with script lines", () => {
  for (const chapter of GAME_SCRIPT_CHAPTERS.filter((item) => item.scope === "act1")) {
    const callouts = chapter.pages.flatMap((page) => page.callouts || []);
    assert.ok(callouts.some((callout) => callout.kind === "playerKnowledge"), `${chapter.id} says what the player learns`);
    const lines = chapter.pages.flatMap((page) => paragraphs(page.text)).filter((paragraph) => parseStoryScriptLine(paragraph));
    // The last dungeon is silent on purpose; every other quest is carried by dialogue.
    assert.ok(lines.length >= 4, `${chapter.id} has ${lines.length} script lines`);
  }
});

test("a paragraph that looks like dialogue is a script line the reader can draw", () => {
  // A quoted sentence with a speaker in front of it that does not parse would be drawn as plain text, or as a
  // bubble with a guessed speaker. Catch those here.
  const suspect = /^[A-Z][\p{L}'’ ]{0,30}(\s*\([^()]*\))?\s*:\s*["“]/u;
  for (const chapter of GAME_SCRIPT_CHAPTERS) {
    for (const page of chapter.pages) {
      for (const paragraph of paragraphs(page.text)) {
        if (suspect.test(paragraph)) assert.ok(parseStoryScriptLine(paragraph), `${page.id}: ${paragraph}`);
      }
    }
  }
});

test("the World Guide has its collections, with a page id for every page", () => {
  assert.deepEqual(GAME_SCRIPT_GUIDE_COLLECTIONS.map((collection) => collection.id), [
    "writers-room",
    "characters",
    "peoples",
    "places",
    "factions",
    "magic",
    "creatures",
    "quests",
    "lore"
  ]);
  const pageIds = GAME_SCRIPT_GUIDE_COLLECTIONS.flatMap((collection) => collection.pages.map((page) => page.id));
  assert.equal(new Set(pageIds).size, pageIds.length);
  for (const collection of GAME_SCRIPT_GUIDE_COLLECTIONS) {
    // Its own pages only: no Cook Book section is pulled in beside them.
    assert.equal(collection.sourceSectionId, undefined, collection.id);
    assert.ok(collection.pages.length >= 3, collection.id);
    for (const page of collection.pages) {
      assert.equal(page.pageType, "generic");
      assert.ok(page.summary.length > 30, page.id);
      assert.ok(plain(page.fullText).length > 100, page.id);
    }
  }
});

test("the journal stays small enough to keep in the browser beside the rest of the Cook Book", () => {
  const size = JSON.stringify({ chapters: GAME_SCRIPT_CHAPTERS, guideCollections: GAME_SCRIPT_GUIDE_COLLECTIONS }).length;
  assert.ok(size < 600_000, `Game Script journal is ${size} characters`);
});
