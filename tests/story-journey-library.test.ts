import { test } from "node:test";
import assert from "node:assert/strict";
import type { StoryJourneyChapterRecord, StoryJourneyReaderAppearance, StoryJourneyScope } from "../src/types.ts";
import {
  STORY_BOOKS,
  buildStoryBookSummaries,
  buildStorySnippet,
  chapterWordCount,
  chaptersInBook,
  findStoryContinueTarget,
  formatReadingTime,
  insertChapterIntoBook,
  moveChapterToBook,
  moveChapterWithinBook,
  normalizeStoryReaderBook,
  readingMinutes,
  searchStoryJourney,
  storyBookDisplayTitle,
  storyChapterScope,
  topStoryThreads
} from "../src/utils/storyJourneyLibrary.ts";
import {
  DEFAULT_STORY_READER_PREFS,
  STORY_READER_TEXT_OFFSET_MAX,
  applyStoryReaderPrefs,
  isLightStoryColor,
  normalizeStoryReaderPrefs
} from "../src/utils/storyReaderPrefs.ts";

// The team look the app starts with (src/utils/storyJourneyData.ts, which node cannot load: it imports Vite text files).
const DEFAULT_STORY_READER_APPEARANCE: StoryJourneyReaderAppearance = {
  backgroundColor: "#020b18",
  chapterIndicatorColor: "#deaa5e",
  sequenceIndicatorColor: "#deaa5e",
  accentColor: "#deaa5e",
  highlightedTextColor: "#deaa5e",
  linkColor: "#deaa5e",
  headingTextColor: "#f3e4ca",
  bodyTextColor: "#e3dbd1",
  mutedTextColor: "#c3bab6",
  headingFont: "classic",
  bodyFont: "classic",
  bodyFontSize: 17,
  lineHeight: 1.78,
  contentWidth: 760,
  grainStrength: 7
};

function chapter(
  id: string,
  scope: StoryJourneyScope | undefined,
  overrides: Partial<StoryJourneyChapterRecord> = {}
): StoryJourneyChapterRecord {
  return {
    id,
    title: `Title ${id}`,
    subtitle: `Subtitle ${id}`,
    timelineStartLabel: "Pre-Game",
    timelineEndLabel: "Later",
    timelineStartPercent: 0,
    timelineEndPercent: 10,
    era: "Draft",
    scope,
    revealLevel: "Player-Facing",
    shortDescription: `Short description of ${id}.`,
    relatedLore: [],
    pages: [{ id: `${id}-page-1`, title: `Scene ${id}`, text: "one two three four five", relatedLore: [] }],
    ...overrides
  };
}

const ids = (chapters: StoryJourneyChapterRecord[]) => chapters.map((item) => item.id).join(",");

const story = [
  chapter("h1", "history"),
  chapter("h2", "history"),
  chapter("a1", "act1"),
  chapter("a2", "act1"),
  chapter("a3", "act1"),
  chapter("c1", "act3")
];

test("every scope is one book, shelved as game story or lore", () => {
  assert.deepEqual(STORY_BOOKS.map((book) => `${book.shelf}:${book.id}`), ["game:act1", "game:act2", "game:act3", "lore:history"]);
  assert.equal(storyBookDisplayTitle("act1"), "Act I — The Queen Beneath the Frost");
  assert.equal(storyBookDisplayTitle("history"), "General History");
  assert.equal(storyBookDisplayTitle("all"), "The Complete Story");
  assert.equal(normalizeStoryReaderBook("act2"), "act2");
  assert.equal(normalizeStoryReaderBook("nonsense"), "all");
});

test("a chapter without a saved scope is shelved from its text, and a saved scope always wins", () => {
  assert.equal(storyChapterScope(chapter("x", undefined, { title: "Act 2 opener" })), "act2");
  assert.equal(storyChapterScope(chapter("x", undefined, { era: "The final act" })), "act3");
  assert.equal(storyChapterScope(chapter("x", undefined)), "history");
  assert.equal(storyChapterScope(chapter("x", "history", { title: "Act 2 opener" })), "history");
});

test("chaptersInBook returns one book, or everything for the complete story", () => {
  assert.equal(ids(chaptersInBook(story, "act1")), "a1,a2,a3");
  assert.equal(ids(chaptersInBook(story, "act2")), "");
  assert.equal(chaptersInBook(story, "all").length, story.length);
});

test("reading time follows the reading depth and strips rich text", () => {
  const rich = chapter("r", "act1", {
    overviewText: "<p>Overview <strong>words</strong> here</p>",
    pages: [{ id: "p", title: "Scene", text: "<p>alpha beta gamma</p>", detailedText: "<p>delta epsilon</p>", relatedLore: [] }]
  });
  assert.equal(chapterWordCount(rich, "overview"), 3 + 2);
  assert.equal(chapterWordCount(rich, "standard"), 3 + 3);
  assert.equal(chapterWordCount(rich, "detailed"), 3 + 3 + 2);
  assert.equal(readingMinutes(0), 0);
  assert.equal(readingMinutes(5), 1);
  assert.equal(readingMinutes(2200), 10);
  assert.equal(formatReadingTime(0), "Not written yet");
  assert.equal(formatReadingTime(12), "12 min read");
  assert.equal(formatReadingTime(60), "1 h read");
  assert.equal(formatReadingTime(95), "1 h 35 min read");
});

test("book summaries count chapters, progress and the next unread chapter", () => {
  const summaries = buildStoryBookSummaries(story, ["a1", "h1", "h2"]);
  const act1 = summaries.find((summary) => summary.book.id === "act1");
  const act2 = summaries.find((summary) => summary.book.id === "act2");
  const history = summaries.find((summary) => summary.book.id === "history");
  assert.ok(act1 && act2 && history);
  assert.equal(act1.chapters.length, 3);
  assert.equal(act1.readCount, 1);
  assert.equal(act1.nextChapterId, "a2");
  assert.equal(act1.complete, false);
  assert.equal(act2.chapters.length, 0);
  assert.equal(act2.complete, false);
  assert.equal(act2.nextChapterId, "");
  assert.equal(history.complete, true);
  assert.equal(history.nextChapterId, "h1");
});

test("continue reading: a new reader starts at the game story, not the history", () => {
  const target = findStoryContinueTarget(story, "", []);
  assert.ok(target);
  assert.equal(target.chapter.id, "a1");
  assert.equal(target.fresh, true);
  assert.equal(target.chapterNumber, 1);
  assert.equal(target.bookChapterCount, 3);
});

test("continue reading: returns to the chapter last open, then to the next unread one", () => {
  const midChapter = findStoryContinueTarget(story, "a2", ["a1"]);
  assert.equal(midChapter?.chapter.id, "a2");
  assert.equal(midChapter?.fresh, false);

  const afterFinishing = findStoryContinueTarget(story, "a2", ["a1", "a2"]);
  assert.equal(afterFinishing?.chapter.id, "a3");
  assert.equal(afterFinishing?.chapterNumber, 3);

  // The book is finished: go on to the first unread chapter anywhere, acts before history.
  const nextBook = findStoryContinueTarget(story, "a3", ["a1", "a2", "a3"]);
  assert.equal(nextBook?.chapter.id, "c1");

  const everythingRead = findStoryContinueTarget(story, "a3", story.map((item) => item.id));
  assert.equal(everythingRead?.chapter.id, "a3");
  assert.equal(findStoryContinueTarget([], "a1", []), null);
});

test("threads are the lore terms shared by several chapters, most common first", () => {
  const chapters = [
    chapter("a", "act1", { relatedLore: ["Gwen", "Tohm", "Act I"] }),
    // "Act I" only names the book, so it is not offered as a thread.
    chapter("b", "act1", { threads: ["gwen"], relatedLore: ["Frost", "Act I"] }),
    chapter("c", "act1", { pages: [{ id: "c-1", title: "Scene", text: "text", relatedLore: ["Gwen", "Tohm"] }] })
  ];
  assert.deepEqual(topStoryThreads(chapters), [
    { term: "Gwen", chapterCount: 3 },
    { term: "Tohm", chapterCount: 2 }
  ]);
});

test("snippets surround the first match and mark where the text was cut", () => {
  const snippet = buildStorySnippet("<p>The quick brown fox jumps over the lazy dog near the frozen river bank today.</p>", "LAZY", 12);
  assert.ok(snippet);
  assert.equal(snippet.match, "lazy");
  assert.ok(snippet.before.startsWith("…"));
  assert.ok(snippet.after.endsWith("…"));
  assert.equal(buildStorySnippet("nothing here", "zebra"), null);
  assert.equal(buildStorySnippet("short lazy text", "lazy")?.before, "short ");
});

test("search finds chapters, sequences and world guide pages, best title match first", () => {
  const chapters = [
    chapter("a1", "act1", { title: "The Frost Gate", shortDescription: "A gate in the snow." }),
    chapter("a2", "act1", {
      title: "Homecoming",
      pages: [{ id: "a2-1", title: "Kitchen", text: "The frost crept under the door.", relatedLore: [] }]
    })
  ];
  const guide = [
    { id: "g1", title: "Frost Queen", eyebrow: "Character", summary: "Ruler of the ice.", fullText: "", tags: [], sectionLabel: "Characters" },
    { id: "g2", title: "Tohm", eyebrow: "Character", summary: "A cook.", fullText: "", tags: ["frostbitten"], sectionLabel: "Characters" },
    { id: "g3", title: "Pantry", eyebrow: "Place", summary: "Shelves.", fullText: "", tags: [], sectionLabel: "Places" }
  ];
  const results = searchStoryJourney("frost", chapters, guide);
  // A title that starts with the term outranks one that only contains it; text and tag matches come last.
  assert.deepEqual(results.map((result) => result.id), ["guide:g1", "chapter:a1", "guide:g2", "sequence:a2:a2-1"]);
  const sequence = results.find((result) => result.kind === "sequence");
  assert.ok(sequence && sequence.kind === "sequence");
  assert.equal(sequence.chapterId, "a2");
  assert.equal(sequence.pageId, "a2-1");
  assert.equal(sequence.context, "Act I · Chapter 2 · Homecoming");
  assert.equal(sequence.snippet?.match, "frost");
  assert.equal(results.find((result) => result.id === "guide:g1")?.context, "World Guide · Characters");
  assert.deepEqual(searchStoryJourney("f", chapters, guide), []);
  assert.deepEqual(searchStoryJourney("zebra", chapters, guide), []);
});

test("a chapter moves up and down inside its own book only", () => {
  // Chapters of other books sit between the act chapters in the saved order.
  const mixed = [chapter("a1", "act1"), chapter("h1", "history"), chapter("a2", "act1"), chapter("a3", "act1")];
  assert.equal(ids(moveChapterWithinBook(mixed, "a1", 1)), "a2,h1,a1,a3");
  assert.equal(ids(chaptersInBook(moveChapterWithinBook(mixed, "a3", -1), "act1")), "a1,a3,a2");
  assert.equal(moveChapterWithinBook(mixed, "a1", -1), mixed);
  assert.equal(moveChapterWithinBook(mixed, "a3", 1), mixed);
  assert.equal(moveChapterWithinBook(mixed, "h1", 1), mixed);
  assert.equal(moveChapterWithinBook(mixed, "missing", 1), mixed);
});

test("moving a chapter to another book makes it that book's last chapter", () => {
  const moved = moveChapterToBook(story, "a1", "history");
  assert.equal(ids(moved), "h1,h2,a1,a2,a3,c1");
  assert.equal(moved.find((item) => item.id === "a1")?.scope, "history");
  assert.equal(ids(chaptersInBook(moved, "history")), "h1,h2,a1");
  assert.equal(ids(chaptersInBook(moved, "act1")), "a2,a3");

  // An empty book takes its place in the story: Act II sits between Act I and Act III.
  const toEmptyBook = moveChapterToBook(story, "h2", "act2");
  assert.equal(ids(toEmptyBook), "h1,a1,a2,a3,h2,c1");

  assert.equal(moveChapterToBook(story, "a1", "act1"), story);
  assert.equal(moveChapterToBook(story, "missing", "act2"), story);
});

test("moving a chapter whose book was only inferred saves the book on the chapter", () => {
  const inferred = [chapter("x", undefined, { title: "Act 2 opener" }), chapter("a1", "act1")];
  const moved = moveChapterToBook(inferred, "x", "act2");
  assert.equal(moved.find((item) => item.id === "x")?.scope, "act2");
});

test("a new chapter is added at the end of its book", () => {
  assert.equal(ids(insertChapterIntoBook(story, chapter("a4", "act1"))), "h1,h2,a1,a2,a3,a4,c1");
  assert.equal(ids(insertChapterIntoBook(story, chapter("b1", "act2"))), "h1,h2,a1,a2,a3,b1,c1");
  assert.equal(ids(insertChapterIntoBook([], chapter("b1", "act2"))), "b1");
  assert.equal(ids(insertChapterIntoBook(story, chapter("c2", "act3"))), "h1,h2,a1,a2,a3,c1,c2");
});

test("personal reading settings are clamped and sit on top of the team's appearance", () => {
  assert.deepEqual(normalizeStoryReaderPrefs(null), DEFAULT_STORY_READER_PREFS);
  assert.deepEqual(normalizeStoryReaderPrefs({ theme: "neon", textSizeOffset: 99, width: "huge" }), {
    theme: "team",
    textSizeOffset: STORY_READER_TEXT_OFFSET_MAX,
    width: "team"
  });

  const team = { ...DEFAULT_STORY_READER_APPEARANCE, bodyFontSize: 18, contentWidth: 800 };
  assert.deepEqual(applyStoryReaderPrefs(team, DEFAULT_STORY_READER_PREFS), team);

  const sepia = applyStoryReaderPrefs(team, { theme: "sepia", textSizeOffset: 2, width: "narrow" });
  assert.equal(sepia.bodyFontSize, 20);
  assert.equal(sepia.contentWidth, 620);
  assert.notEqual(sepia.backgroundColor, team.backgroundColor);
  // Fonts and line height stay the team's.
  assert.equal(sepia.headingFont, team.headingFont);
  assert.equal(sepia.lineHeight, team.lineHeight);

  assert.equal(isLightStoryColor(sepia.backgroundColor), true);
  assert.equal(isLightStoryColor(DEFAULT_STORY_READER_APPEARANCE.backgroundColor), false);
  assert.equal(isLightStoryColor("not a colour"), false);
});
