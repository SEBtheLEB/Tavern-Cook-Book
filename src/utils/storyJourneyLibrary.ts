// Story Journey library model: how chapters are shelved into books, how long they take to read,
// what "continue reading" points at, search, and moving chapters between books.
// Pure functions only (no DOM, no React) so they can be tested with node (tests/story-journey-library.test.ts).

import type { StoryJourneyChapterRecord, StoryJourneyScope } from "../types";
import { richTextToPlainText } from "./richText";

/** A book is one story scope. The reader opens one book at a time, or "all" for the complete story. */
export type StoryBookId = StoryJourneyScope;
export type StoryReaderBook = StoryBookId | "all";
export type StoryShelfId = "game" | "lore";
export type StoryReadingDepth = "overview" | "standard" | "detailed";

export interface StoryBookDefinition {
  id: StoryBookId;
  shelf: StoryShelfId;
  /** Roman numeral shown on the book's spine. Empty for the history book. */
  numeral: string;
  title: string;
  subtitle: string;
  eyebrow: string;
  description: string;
  emptyHint: string;
}

export interface StoryShelfDefinition {
  id: StoryShelfId;
  title: string;
  description: string;
  icon: string;
}

/** Reading order of the complete story: history first, then the acts. */
export const STORY_BOOK_ORDER: StoryBookId[] = ["history", "act1", "act2", "act3"];

export const STORY_SHELVES: StoryShelfDefinition[] = [
  {
    id: "game",
    title: "The Game Story",
    description: "The playable story, act by act, in the order the player lives it.",
    icon: "Gamepad2"
  },
  {
    id: "lore",
    title: "World History & Lore",
    description: "What happened before the game begins: the background behind the story.",
    icon: "Landmark"
  }
];

export const STORY_BOOKS: StoryBookDefinition[] = [
  {
    id: "act1",
    shelf: "game",
    numeral: "I",
    title: "Act I",
    subtitle: "The Queen Beneath the Frost",
    eyebrow: "Playable Story",
    description: "Opening playable arc, Whisker Woods, the first corruption threads, and the first recipe-page recovery.",
    emptyHint: "Act I has no chapters yet."
  },
  {
    id: "act2",
    shelf: "game",
    numeral: "II",
    title: "Act II",
    subtitle: "",
    eyebrow: "Playable Story",
    description: "Middle-game story chapters, expanding regions, deeper food magic, and rising danger.",
    emptyHint: "Act II has not been written yet."
  },
  {
    id: "act3",
    shelf: "game",
    numeral: "III",
    title: "Act III",
    subtitle: "",
    eyebrow: "Playable Story",
    description: "Late-game reveals, final-act setup, hidden truths, and the story's biggest confrontations.",
    emptyHint: "Act III has not been written yet."
  },
  {
    id: "history",
    shelf: "lore",
    numeral: "",
    title: "General History",
    subtitle: "The timeline before the game",
    eyebrow: "World Lore",
    description: "The lore timeline, from ancient history to the events that set the game in motion.",
    emptyHint: "No history chapters yet."
  }
];

export function storyBookDefinition(id: StoryBookId): StoryBookDefinition {
  return STORY_BOOKS.find((book) => book.id === id) || STORY_BOOKS[0];
}

export function storyBookDisplayTitle(id: StoryReaderBook): string {
  if (id === "all") return "The Complete Story";
  const book = storyBookDefinition(id);
  return book.subtitle && book.shelf === "game" ? `${book.title} — ${book.subtitle}` : book.title;
}

export function normalizeStoryReaderBook(value: unknown): StoryReaderBook {
  return value === "all" || value === "history" || value === "act1" || value === "act2" || value === "act3" ? value : "all";
}

export function normalizeStoryJourneyScope(value: unknown): StoryJourneyScope {
  if (value === "history" || value === "act1" || value === "act2" || value === "act3") return value;
  return "history";
}

function normalizeTerm(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** The book a chapter belongs to: its saved scope, or a guess from its text for chapters saved before scopes existed. */
export function storyChapterScope(chapter: StoryJourneyChapterRecord): StoryJourneyScope {
  if (chapter.scope) return normalizeStoryJourneyScope(chapter.scope);
  const haystack = normalizeTerm([
    chapter.id,
    chapter.title,
    chapter.subtitle,
    chapter.era,
    chapter.timelineStartLabel,
    chapter.timelineEndLabel,
    chapter.shortDescription,
    ...chapter.relatedLore,
    ...chapter.pages.flatMap((page) => [page.title, ...page.relatedLore])
  ].join(" "));

  if (/\bact\s*1\b/.test(haystack) || haystack.includes("act-one")) return "act1";
  if (/\bact\s*2\b/.test(haystack) || haystack.includes("act-two")) return "act2";
  if (/\bact\s*3\b/.test(haystack) || haystack.includes("act-three") || haystack.includes("final act")) return "act3";
  return "history";
}

export function chaptersInBook(chapters: StoryJourneyChapterRecord[], book: StoryReaderBook) {
  return book === "all" ? chapters : chapters.filter((chapter) => storyChapterScope(chapter) === book);
}

// ---------------------------------------------------------------------------------------------
// Reading time

const WORDS_PER_MINUTE = 220;

export function countStoryWords(value: string | undefined) {
  const text = richTextToPlainText(String(value || "")).trim();
  return text ? text.split(/\s+/).length : 0;
}

export function chapterWordCount(chapter: StoryJourneyChapterRecord, depth: StoryReadingDepth = "standard") {
  const overview = countStoryWords(chapter.overviewText || chapter.shortDescription);
  if (depth === "overview") return overview + countStoryWords(chapter.subtitle);
  const pages = chapter.pages.reduce((total, page) => total
    + countStoryWords(page.text)
    + (depth === "detailed" ? countStoryWords(page.detailedText) : 0), 0);
  return overview + pages;
}

export function readingMinutes(words: number) {
  return words <= 0 ? 0 : Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function formatReadingTime(minutes: number) {
  if (minutes <= 0) return "Not written yet";
  if (minutes < 60) return `${minutes} min read`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min read` : `${hours} h read`;
}

// ---------------------------------------------------------------------------------------------
// Books and progress

export interface StoryBookSummary {
  book: StoryBookDefinition;
  chapters: StoryJourneyChapterRecord[];
  sequenceCount: number;
  words: number;
  minutes: number;
  readCount: number;
  /** First chapter not marked read, or the first chapter when the whole book is read. */
  nextChapterId: string;
  complete: boolean;
}

export function buildStoryBookSummaries(
  chapters: StoryJourneyChapterRecord[],
  completedChapterIds: string[],
  depth: StoryReadingDepth = "standard"
): StoryBookSummary[] {
  const completed = new Set(completedChapterIds);
  return STORY_BOOKS.map((book) => {
    const bookChapters = chaptersInBook(chapters, book.id);
    const words = bookChapters.reduce((total, chapter) => total + chapterWordCount(chapter, depth), 0);
    const readCount = bookChapters.filter((chapter) => completed.has(chapter.id)).length;
    const nextUnread = bookChapters.find((chapter) => !completed.has(chapter.id));
    return {
      book,
      chapters: bookChapters,
      sequenceCount: bookChapters.reduce((total, chapter) => total + chapter.pages.length, 0),
      words,
      minutes: readingMinutes(words),
      readCount,
      nextChapterId: (nextUnread || bookChapters[0])?.id || "",
      complete: bookChapters.length > 0 && readCount === bookChapters.length
    };
  });
}

export interface StoryContinueTarget {
  chapter: StoryJourneyChapterRecord;
  book: StoryBookDefinition;
  /** 1-based position of the chapter inside its book. */
  chapterNumber: number;
  bookChapterCount: number;
  /** True when nothing has been read yet, so the button should say "Start reading". */
  fresh: boolean;
}

/**
 * Where "Continue reading" goes: the chapter last open if it is still unread, otherwise the first unread chapter
 * after it in its book, otherwise the first unread chapter anywhere (acts before history), otherwise the last open one.
 */
export function findStoryContinueTarget(
  chapters: StoryJourneyChapterRecord[],
  lastChapterId: string,
  completedChapterIds: string[]
): StoryContinueTarget | null {
  if (!chapters.length) return null;
  const completed = new Set(completedChapterIds);
  const describe = (chapter: StoryJourneyChapterRecord, fresh: boolean): StoryContinueTarget => {
    const book = storyBookDefinition(storyChapterScope(chapter));
    const bookChapters = chaptersInBook(chapters, book.id);
    return {
      chapter,
      book,
      chapterNumber: bookChapters.findIndex((item) => item.id === chapter.id) + 1,
      bookChapterCount: bookChapters.length,
      fresh
    };
  };

  const last = chapters.find((chapter) => chapter.id === lastChapterId);
  const untouched = !completed.size && (!last || chapters[0].id === last.id);
  if (last && !completed.has(last.id) && !untouched) return describe(last, false);
  if (last) {
    const bookChapters = chaptersInBook(chapters, storyChapterScope(last));
    const index = bookChapters.findIndex((chapter) => chapter.id === last.id);
    const nextUnread = bookChapters.slice(index + 1).find((chapter) => !completed.has(chapter.id));
    if (nextUnread && !untouched) return describe(nextUnread, false);
  }
  const libraryOrder = STORY_BOOKS.flatMap((book) => chaptersInBook(chapters, book.id));
  const firstUnread = libraryOrder.find((chapter) => !completed.has(chapter.id));
  if (firstUnread) return describe(firstUnread, untouched);
  return describe(last || libraryOrder[0] || chapters[0], false);
}

// ---------------------------------------------------------------------------------------------
// Threads

export interface StoryThreadSummary {
  term: string;
  chapterCount: number;
}

/** Lore terms that run through several chapters, most common first. */
const BOOK_NAME_TERM = /^(act\s+(i{1,3}|[123]|one|two|three)|general history( timeline)?)$/i;

export function topStoryThreads(chapters: StoryJourneyChapterRecord[], limit = 18): StoryThreadSummary[] {
  const counts = new Map<string, { term: string; chapterIds: Set<string> }>();
  chapters.forEach((chapter) => {
    const terms = [
      ...(chapter.threads || []),
      ...chapter.relatedLore,
      ...chapter.pages.flatMap((page) => [...(page.threads || []), ...page.relatedLore])
    ];
    terms.forEach((raw) => {
      const term = String(raw || "").trim();
      if (!term) return;
      const key = normalizeTerm(term);
      // A tag that only names a book ("Act I", "General History Timeline") is that book, not a thread through it.
      if (BOOK_NAME_TERM.test(key)) return;
      const current = counts.get(key) || { term, chapterIds: new Set<string>() };
      current.chapterIds.add(chapter.id);
      counts.set(key, current);
    });
  });
  return Array.from(counts.values())
    .map((item) => ({ term: item.term, chapterCount: item.chapterIds.size }))
    .filter((item) => item.chapterCount >= 2)
    .sort((left, right) => right.chapterCount - left.chapterCount || left.term.localeCompare(right.term))
    .slice(0, limit);
}

// ---------------------------------------------------------------------------------------------
// Search

export interface StorySearchSnippet {
  before: string;
  match: string;
  after: string;
}

export interface StorySearchGuideItem {
  id: string;
  title: string;
  eyebrow: string;
  summary: string;
  fullText: string;
  tags: string[];
  sectionLabel: string;
}

export type StorySearchResult =
  | {
      kind: "chapter" | "sequence";
      id: string;
      chapterId: string;
      pageId?: string;
      title: string;
      context: string;
      snippet: StorySearchSnippet | null;
      score: number;
    }
  | {
      kind: "guide";
      id: string;
      itemId: string;
      title: string;
      context: string;
      snippet: StorySearchSnippet | null;
      score: number;
    };

export function buildStorySnippet(text: string, query: string, radius = 70): StorySearchSnippet | null {
  const plain = richTextToPlainText(String(text || "")).replace(/\s+/g, " ").trim();
  const needle = query.trim().toLowerCase();
  if (!plain || !needle) return null;
  const index = plain.toLowerCase().indexOf(needle);
  if (index < 0) return null;
  const start = Math.max(0, index - radius);
  const end = Math.min(plain.length, index + needle.length + radius);
  const before = plain.slice(start, index);
  const after = plain.slice(index + needle.length, end);
  return {
    before: `${start > 0 ? "…" : ""}${start > 0 ? before.replace(/^\S*\s/, "") : before}`,
    match: plain.slice(index, index + needle.length),
    after: `${end < plain.length ? after.replace(/\s\S*$/, "") : after}${end < plain.length ? "…" : ""}`
  };
}

function titleScore(title: string, needle: string) {
  const value = title.toLowerCase();
  if (value === needle) return 100;
  if (value.startsWith(needle)) return 80;
  if (new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(value)) return 65;
  return value.includes(needle) ? 50 : 0;
}

/** Search chapters, their sequences and World Guide pages. Title matches rank above text matches. */
export function searchStoryJourney(
  query: string,
  chapters: StoryJourneyChapterRecord[],
  guideItems: StorySearchGuideItem[],
  limit = 40
): StorySearchResult[] {
  const needle = query.trim().toLowerCase();
  if (needle.length < 2) return [];
  const results: StorySearchResult[] = [];

  chapters.forEach((chapter) => {
    const book = storyBookDefinition(storyChapterScope(chapter));
    const bookChapters = chaptersInBook(chapters, book.id);
    const number = bookChapters.findIndex((item) => item.id === chapter.id) + 1;
    const context = `${book.title} · Chapter ${number}`;
    const overview = `${chapter.subtitle} ${chapter.overviewText || chapter.shortDescription}`;
    const chapterTitleScore = titleScore(chapter.title, needle);
    const overviewSnippet = buildStorySnippet(overview, needle);
    if (chapterTitleScore || overviewSnippet) {
      results.push({
        kind: "chapter",
        id: `chapter:${chapter.id}`,
        chapterId: chapter.id,
        title: chapter.title,
        context,
        snippet: overviewSnippet || buildStorySnippet(chapter.subtitle, needle),
        score: chapterTitleScore ? chapterTitleScore + 10 : 30
      });
    }
    chapter.pages.forEach((page, pageIndex) => {
      const pageId = page.id || `${chapter.id}-page-${pageIndex + 1}`;
      const pageTitleScore = titleScore(page.title, needle);
      const snippet = buildStorySnippet(page.text, needle) || buildStorySnippet(page.detailedText || "", needle);
      if (!pageTitleScore && !snippet) return;
      // A single-sequence chapter whose sequence repeats the chapter title would list the same place twice.
      if (pageTitleScore && chapterTitleScore && !snippet && chapter.pages.length === 1) return;
      results.push({
        kind: "sequence",
        id: `sequence:${chapter.id}:${pageId}`,
        chapterId: chapter.id,
        pageId,
        title: page.title,
        context: `${context} · ${chapter.title}`,
        snippet,
        score: pageTitleScore ? pageTitleScore : 20
      });
    });
  });

  guideItems.forEach((item) => {
    const itemTitleScore = titleScore(item.title, needle);
    const snippet = buildStorySnippet(item.summary, needle) || buildStorySnippet(item.fullText, needle);
    const tagHit = item.tags.some((tag) => tag.toLowerCase().includes(needle));
    if (!itemTitleScore && !snippet && !tagHit) return;
    const summaryText = richTextToPlainText(item.summary).replace(/\s+/g, " ").trim();
    results.push({
      kind: "guide",
      id: `guide:${item.id}`,
      itemId: item.id,
      title: item.title,
      context: `World Guide · ${item.sectionLabel}`,
      // A title or tag match still shows what the page is about.
      snippet: snippet || (summaryText ? { before: "", match: "", after: summaryText.slice(0, 140) } : null),
      score: itemTitleScore ? itemTitleScore + 5 : tagHit ? 25 : 15
    });
  });

  return results
    .sort((left, right) => right.score - left.score)
    .slice(0, limit);
}

// ---------------------------------------------------------------------------------------------
// Arranging chapters

/** Swap a chapter with its neighbour inside the same book. Chapters of other books keep their places. */
export function moveChapterWithinBook(
  chapters: StoryJourneyChapterRecord[],
  chapterId: string,
  direction: -1 | 1
): StoryJourneyChapterRecord[] {
  const index = chapters.findIndex((chapter) => chapter.id === chapterId);
  if (index < 0) return chapters;
  const scope = storyChapterScope(chapters[index]);
  let neighbour = index + direction;
  while (neighbour >= 0 && neighbour < chapters.length && storyChapterScope(chapters[neighbour]) !== scope) {
    neighbour += direction;
  }
  if (neighbour < 0 || neighbour >= chapters.length) return chapters;
  const next = [...chapters];
  [next[index], next[neighbour]] = [next[neighbour], next[index]];
  return next;
}

/**
 * Place a chapter as the last chapter of its own book (a new chapter, or one that just changed books). When the book
 * is empty the chapter goes where the book belongs in the complete story (history, Act I, Act II, Act III).
 */
export function insertChapterIntoBook(
  chapters: StoryJourneyChapterRecord[],
  chapter: StoryJourneyChapterRecord
): StoryJourneyChapterRecord[] {
  const book = storyChapterScope(chapter);
  const rest = chapters.filter((item) => item.id !== chapter.id);
  let lastOfBook = -1;
  rest.forEach((item, position) => {
    if (storyChapterScope(item) === book) lastOfBook = position;
  });
  if (lastOfBook >= 0) {
    rest.splice(lastOfBook + 1, 0, chapter);
    return rest;
  }
  const laterBooks = new Set(STORY_BOOK_ORDER.slice(STORY_BOOK_ORDER.indexOf(book) + 1));
  const firstLater = rest.findIndex((item) => laterBooks.has(storyChapterScope(item)));
  if (firstLater >= 0) rest.splice(firstLater, 0, chapter);
  else rest.push(chapter);
  return rest;
}

/** Put a chapter into another book, as that book's last chapter. */
export function moveChapterToBook(
  chapters: StoryJourneyChapterRecord[],
  chapterId: string,
  book: StoryBookId
): StoryJourneyChapterRecord[] {
  const chapter = chapters.find((item) => item.id === chapterId);
  if (!chapter) return chapters;
  if (storyChapterScope(chapter) === book && chapter.scope === book) return chapters;
  return insertChapterIntoBook(chapters, { ...chapter, scope: book });
}
