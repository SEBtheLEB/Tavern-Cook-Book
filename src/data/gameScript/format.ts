// How the Game Script journal is written down in this folder, and how it becomes Story Journey records.
// Pure code (no Vite imports), so node can build and test the journal: tests/story-journey-game-script.test.ts.
//
// The text is written in a small Markdown:
//   a blank line starts a new paragraph
//   ## Heading          a heading inside a World Guide page
//   ### Label           a small label inside a chapter ("The world shows", "Barks")
//   - item              a list
//   **bold**  *italic*
//   Tohm (not looking up): "You are late."      a script line, drawn as that speaker's dialogue bubble

import type {
  StoryJourneyCallout,
  StoryJourneyChapterRecord,
  StoryJourneyGuideCollectionRecord,
  StoryJourneyGuidePageRecord,
  StoryJourneyPageRecord,
  StoryJourneyRevealLevel,
  StoryJourneyScope
} from "../../types";

export const GAME_SCRIPT_STAMP = "2026-12-03T12:00:00.000Z";

const escapeHtml = (value: string) => value
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;");

const inline = (value: string) => escapeHtml(value)
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");

/** Turn the folder's small Markdown into the rich text the Story Journey stores. */
export function scriptToRichText(source: string): string {
  return source
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length)
    .map((lines) => {
      if (lines.every((line) => line.startsWith("- "))) {
        return `<ul>${lines.map((line) => `<li>${inline(line.slice(2))}</li>`).join("")}</ul>`;
      }
      const text = lines.join(" ");
      if (text.startsWith("### ")) return `<h4>${inline(text.slice(4))}</h4>`;
      if (text.startsWith("## ")) return `<h3>${inline(text.slice(3))}</h3>`;
      return `<p>${inline(text)}</p>`;
    })
    .join("");
}

export const slug = (value: string) => value
  .toLowerCase()
  .replace(/['’]/g, "")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

// ---------------------------------------------------------------------------------------------
// Chapters

export interface ScriptBeat {
  title: string;
  /** The scene as the player lives it: what they do, see and hear. Shown at "Story" depth. */
  scene: string;
  /** Writer's notes: what the world shows, barks, what this sets up. Shown at "Full detail" depth. */
  notes?: string;
  /** What the player knows once this beat is over. */
  learns?: string;
  /** What is different in the game after this beat: an ability, a route, a relationship. */
  changes?: string;
  /** The truth underneath, for writers. The player must not learn it here. */
  secret?: string;
  /** Something this draft added or decided that the earlier writing did not settle. The owner's call. */
  draftCall?: string;
  lore?: string[];
}

export interface ScriptChapter {
  id: string;
  title: string;
  /** One line: what kind of beat this is and where. Shown under the title. */
  subtitle: string;
  /** Two or three sentences. Shown at every reading depth. */
  summary: string;
  scope: StoryJourneyScope;
  /** A side job: optional, taken between main quests. It is shelved after its act's main quests. */
  side?: boolean;
  reveal?: StoryJourneyRevealLevel;
  lore: string[];
  beats: ScriptBeat[];
}

const callout = (pageId: string, kind: StoryJourneyCallout["kind"], label: string, text: string | undefined): StoryJourneyCallout[] =>
  text ? [{ id: `${pageId}-${kind}`, kind, label, text }] : [];

const bookEra: Record<StoryJourneyScope, string> = {
  history: "Before the game",
  act1: "Act I · The Queen Beneath the Frost",
  act2: "Act II",
  act3: "Act III"
};

export function buildScriptChapters(chapters: ScriptChapter[]): StoryJourneyChapterRecord[] {
  // Main quests and side jobs are numbered separately: "Act I · Quest 3", "Act I · Side job 3".
  const perBook = new Map<string, number>();
  return chapters.map((chapter) => {
    const shelf = `${chapter.scope}:${chapter.side ? "side" : "main"}`;
    const order = (perBook.get(shelf) || 0) + 1;
    perBook.set(shelf, order);
    const label = chapter.scope === "history"
      ? `Before the game · ${order}`
      : `${bookEra[chapter.scope].split(" · ")[0]} · ${chapter.side ? "Side job" : "Quest"} ${order}`;
    const pages: StoryJourneyPageRecord[] = chapter.beats.map((beat, index) => {
      const pageId = `${chapter.id}-beat-${index + 1}`;
      const lore = Array.from(new Set([...(beat.lore || []), ...chapter.lore]));
      return {
        id: pageId,
        title: beat.title,
        text: scriptToRichText(beat.scene),
        detailedText: beat.notes ? scriptToRichText(beat.notes) : undefined,
        imageUrl: "",
        imagePlaceholder: "",
        caption: "",
        relatedLore: lore,
        threads: lore,
        callouts: [
          ...callout(pageId, "playerKnowledge", "The player learns", beat.learns),
          ...callout(pageId, "consequence", "What changes", beat.changes),
          ...callout(pageId, "revelation", "Writers only", beat.secret),
          ...callout(pageId, "canonGap", "New in this draft: your call", beat.draftCall)
        ],
        sourceRecords: []
      };
    });
    return {
      id: chapter.id,
      title: chapter.title,
      subtitle: chapter.subtitle,
      timelineStartLabel: label,
      timelineEndLabel: label,
      timelineStartPercent: 0,
      timelineEndPercent: 0,
      era: bookEra[chapter.scope],
      scope: chapter.scope,
      revealLevel: chapter.reveal || (chapter.scope === "history" ? "Pre-Game" : "Player-Facing"),
      shortDescription: chapter.summary,
      overviewText: scriptToRichText(chapter.summary),
      coverImageUrl: "",
      relatedLore: chapter.lore,
      threads: chapter.lore,
      sourceRecords: [],
      developerNotes: "Game Script journal. Rewritten from the Original journal and the Cook Book's lore entries.",
      pages
    };
  });
}

// ---------------------------------------------------------------------------------------------
// World Guide

export interface ScriptGuidePage {
  title: string;
  /** The small line above the title, such as "Main character" or "Place". */
  kind: string;
  /** One or two plain sentences. Shown on the card and at the top of the page. */
  summary: string;
  body: string;
  tags?: string[];
}

export interface ScriptGuideCollection {
  id: string;
  title: string;
  description: string;
  pages: ScriptGuidePage[];
}

export function buildScriptGuideCollections(collections: ScriptGuideCollection[]): StoryJourneyGuideCollectionRecord[] {
  return collections.map((collection) => ({
    id: collection.id,
    title: collection.title,
    description: collection.description,
    // No source section: this journal's World Guide holds only the pages written for it.
    hiddenSourceItemIds: [],
    pages: collection.pages.map((page): StoryJourneyGuidePageRecord => ({
      id: `gs-${collection.id}-${slug(page.title)}`,
      pageType: "generic",
      title: page.title,
      eyebrow: page.kind,
      summary: page.summary,
      fullText: scriptToRichText(page.body),
      tags: page.tags || [],
      createdAt: GAME_SCRIPT_STAMP,
      updatedAt: GAME_SCRIPT_STAMP
    }))
  }));
}
