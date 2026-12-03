# Story Journey

The Story Journey is where the team reads and writes the story of the game and the history of its world. It is organised like a small library: books you read from start to finish, and a World Guide you look things up in.

## How it is organised

**Books.** Every chapter belongs to one book.

| Shelf | Book | What goes in it |
| --- | --- | --- |
| The Game Story | Act I, Act II, Act III | The story the player plays, in the order they live it. |
| World History & Lore | General History | What happened before the game: wars, treaties, founding events. |

A chapter's book is the **Book** field you set when you create or edit the chapter. Older chapters that never had one are shelved by their wording: text that mentions Act I, II or III goes to that act, anything else to General History. Setting the Book field once makes it permanent.

**The Complete Story** is every book in one long page: history first, then the acts in order.

**World Guide.** Characters, peoples, places, factions, magic, creatures, quests and mysteries. Each collection has its own page of cards, and each card opens a full page. Words in the story that match a World Guide page are links to it.

**Threads.** A thread is a character, place or idea that several chapters share (taken from the chapters' Related Lore and Threads). Following one shows only those chapters, across every book.

## Two journals

The Story Journey holds two journals of the same story. The switch is at the top left of every Story Journey screen, beside **Library**.

| Journal | What it is | Use it for |
| --- | --- | --- |
| **Original** | The story as first written, as prose. | Reading the story as a story. |
| **Game Script** | The same story written for the game: quests cut into beats, what the player does, sees and hears, script lines, and what the world shows without words. | Writing quests, dialogue and levels. |

Each journal has its own chapters, its own World Guide and its own reading place. Switching never changes the other journal, and the app remembers which one you had open.

**The Game Script journal** has:

- **Before the game**: the history, told the way people in the world tell it, with where the player finds each piece.
- **Act I**: fifteen main quests in play order, then eleven side jobs (marked *Side job*, with where each is and when it opens). **Acts II and III**: one direction chapter each.
- **World Guide**: a **Writers' Room** (house style, the script-line format, open canon calls), voice sheets for every speaking character, places written as levels, factions, magic, creatures, a quest list and quest card, a secrets ledger and the objects that carry the story.

Its three reading depths mean: **Summary** is two or three sentences per quest; **Story** is the scene as played; **Full detail** adds the writer's notes for each beat (*The world shows*, *Barks*, *Sets up*). The coloured notes under a beat are **The player learns**, **What changes**, **Writers only** (the truth the player must not learn yet) and **New in this draft: your call** (something the Game Script decided or added that the Original did not settle).

**Script lines.** In either journal, a paragraph written as a name, a colon and a quoted line is drawn as that speaker's dialogue bubble, with no guessing:

```
Tohm: "You are late."
Tohm (not turning round): "You are late."
```

The words in brackets are an acting note and appear above the bubble. Any name works, including one-off speakers such as `Examiner`. One spoken line per paragraph. A bulleted or numbered list is always drawn as a list, so a list of barks stays a list.

**Where the Game Script comes from.** The app ships with the Game Script (`src/data/gameScript/`). Everyone reads that copy until an editor changes the journal in the app. From the first edit, the edited journal is kept with the team's data and publishes like any other story change ("Story Journey: Game Script journal" in the publish list). After that, changing the files in `src/data/gameScript/` no longer changes what the team sees.

## Reading

The Story Journey opens on the **library**:

- **Continue reading** takes you back to the chapter you last had open, or to the next one you have not read. The first time, it starts at Act I.
- Each book shows how many chapters it has, how long it takes to read and how far you are. **Chapters** opens its contents; click any chapter to start there.
- **Search** (or the `/` key) looks through chapter titles, the story text and the World Guide, and jumps to the exact chapter, sequence or page.

Inside a book:

- The **contents** on the left lists the chapters in order, with the sequences of the chapter you are in. On a phone it folds into a **Contents** row under the top bar.
- The top bar shows which book and chapter you are in. Click the book's name to switch to another book.
- **Summary / Story / Full detail** chooses how much of each chapter is shown: the overview only, the story, or the story with the extended detail text.
- **Listen** reads the book aloud (see below).
- At the end of a book, a card leads to the next book.
- Keys: `/` search, `N` next chapter, `P` previous chapter, `Esc` closes a menu.

**Read marks.** A chapter is ticked as read once you have been reading it for a moment and its end has stayed on screen. Jumping to a chapter or scrolling straight past one does not tick it. You can tick or untick a chapter yourself: the circle next to it in the contents, or the button at the end of the chapter. Read marks are yours alone and are kept in the browser you are using.

**Display.** The Display menu changes the page for you only: Default, Night, Sepia or Paper, the text size and the column width. These are kept in your browser and never change what teammates see.

## Writing and arranging (editors)

- **Add a chapter**: the "Add chapter" button at the bottom of a book's contents, or under a book in the library. The new chapter is added at the end of that book.
- **Edit a chapter**: the chapter's **Actions** menu, or the `...` button next to it in the contents. Editing happens in place, in the reader. The **Book** and **Reveal level** fields are under the title.
- **Reorder**: `...` next to a chapter, then **Move up** or **Move down**. A chapter moves among the chapters of its own book.
- **Move to another book**: `...`, then the book's name. The chapter becomes the last chapter of that book.
- **Cover and images**: `...` next to the chapter, then **Cover and images** (or **Images** in the chapter's Actions menu). A chapter has one cover, and each sequence can have one image. They appear above the text they belong to.
- **World Guide**: open a collection to add, edit or remove its pages, or to edit or delete the collection. "New collection" is on the library page and in Tools.
- **Tools** holds the rest: follow a thread, Canon review, Tavern Scribe, the reader appearance for the whole team, and the dialogue speech bubble.

Chapter numbers are positions: "Chapter 3 of 23" is the third chapter of its book, so reordering renumbers.

## Narration

**Listen** reads what is open: one book when a book is open, the whole story when The Complete Story is open, or the World Guide page you are on.

Recorded team narration is stored per chapter and matched to the text it was recorded from. Editing a chapter's text, or moving a chapter so that its number changes, means the affected part is voiced again the next time it is played or recorded. Nothing else changes for existing recordings.

A chapter that has a single sequence does not show a "Sequence 01" label, and a sequence with the same title as its chapter does not show the title twice. Both are still read aloud exactly as before.

## Where things are kept

| What | Where | Shared with the team |
| --- | --- | --- |
| Original journal: chapters, sequences, images, World Guide. Team reader appearance and speech bubble (used by both journals) | The Cook Book database (`storyJourney`) | Yes |
| Game Script journal, once an editor has changed it | The Cook Book database (`storyJourneyGameScript`) | Yes |
| Game Script journal, until then | The app itself (`src/data/gameScript/`) | Same for everyone |
| Which journal you have open | Browser, `tavernCookBookStoryJourneyEdition` | No |
| Read marks, the book and chapter you were in, reading depth | Browser, `tavernCookBookStoryJourneyState` (Original) and `tavernCookBookStoryJourneyState:gameScript` | No |
| Display settings (theme, text size, width) | Browser, `tavernCookBookStoryReaderPrefs` | No |

## Code map

- `src/components/StoryJourneyPage.tsx`: the page. Screens, the reader, editing, narration.
- `src/components/storyJourney/StoryLibraryHome.tsx`: the library page.
- `src/components/storyJourney/StoryReaderRail.tsx`: the contents list of a book and of a World Guide collection.
- `src/components/storyJourney/StoryGuideCollectionPage.tsx`: a World Guide collection's page of cards.
- `src/components/storyJourney/StorySearchOverlay.tsx`: search.
- `src/utils/storyJourneyLibrary.ts`: books and shelves, reading time, progress, continue reading, threads, search, and moving chapters. No browser code; covered by `tests/story-journey-library.test.ts`.
- `src/utils/storyReaderPrefs.ts`: the personal Display settings.
- `src/utils/storyJourneyEditions.ts`: the two journals, where each keeps its reading place, and the script-line format (`parseStoryScriptLine`). No browser code.
- `src/components/StoryDialogueText.tsx`: turns story text into paragraphs and dialogue bubbles, including script lines.
- `src/data/gameScript/`: the Game Script journal as written. `history.ts`, `actOne.ts`, `sideJobs.ts` and `actsAhead.ts` are the books; `guideWriting.ts`, `guideCast.ts` and `guideWorld.ts` are the World Guide; `format.ts` is the small Markdown they are written in and the builders. `src/data/gameScriptStoryJourney.ts` is the journal the app ships. Covered by `tests/story-journey-game-script.test.ts`, which also checks that every paragraph that looks like dialogue is a script line the reader can draw.
- `src/storyJourney.css`: the styles (`sj-` classes). Colours come from the reader appearance; inside the Story Journey the app's theme colours are mapped onto them, so the reader looks the same in the app's light and dark themes.

Rules to keep when changing the reader:

- Narration walks the elements marked `data-story-narration-block` inside the reader, in page order, and skips anything inside `data-story-narration-ignore`. Put new interface text outside those blocks, or mark it ignored. To hide narrated text from view, clip it; `display: none` removes it from the narration.
- Chapters are laid out up front (no `content-visibility: auto`), so jumps from the contents, search and Continue reading land exactly.
- Opening the Game Script journal must not save it. `StoryJourneyPage` starts with the hash of what it was given and compares incoming copies in the same normalised form; only a real edit calls `onStoryJourneyChange`. The Original journal's built-in chapters and World Guide pages (`mergeStoryExpansionChapters`, the content migrations in `storyJourneyData.ts`) are never added to the Game Script journal.
