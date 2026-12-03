import type { StoryJourneyChapterRecord } from "../../types";
import {
  STORY_SHELVES,
  chapterWordCount,
  formatReadingTime,
  readingMinutes,
  type StoryBookId,
  type StoryBookSummary,
  type StoryContinueTarget,
  type StoryReaderBook,
  type StoryThreadSummary
} from "../../utils/storyJourneyLibrary";
import { Icon } from "../Icon";

export interface StoryLibraryGuideTile {
  id: string;
  label: string;
  description: string;
  count: number;
  icon: string;
}

interface StoryLibraryHomeProps {
  /** Which journal is open, such as "Game Script journal". */
  journalLabel?: string;
  journalNote?: string;
  title: string;
  description: string;
  bookSummaries: StoryBookSummary[];
  completedChapterIds: string[];
  continueTarget: StoryContinueTarget | null;
  guideTiles: StoryLibraryGuideTile[];
  threads: StoryThreadSummary[];
  expandedBooks: StoryBookId[];
  canEdit: boolean;
  onToggleBook: (book: StoryBookId) => void;
  onContinue: () => void;
  onOpenBook: (book: StoryReaderBook, chapterId?: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onToggleChapterRead: (chapterId: string) => void;
  onOpenCollection: (sectionId: string) => void;
  onOpenThread: (term: string) => void;
  onOpenSearch: () => void;
  onAddChapter: (book: StoryBookId) => void;
  onAddCollection: () => void;
}

/** The Story Journey front page: every book and World Guide collection, shelved by what it is. */
export function StoryLibraryHome({
  journalLabel = "",
  journalNote = "",
  title,
  description,
  bookSummaries,
  completedChapterIds,
  continueTarget,
  guideTiles,
  threads,
  expandedBooks,
  canEdit,
  onToggleBook,
  onContinue,
  onOpenBook,
  onOpenChapter,
  onToggleChapterRead,
  onOpenCollection,
  onOpenThread,
  onOpenSearch,
  onAddChapter,
  onAddCollection
}: StoryLibraryHomeProps) {
  const completed = new Set(completedChapterIds);
  const totalChapters = bookSummaries.reduce((total, summary) => total + summary.chapters.length, 0);
  const totalRead = bookSummaries.reduce((total, summary) => total + summary.readCount, 0);
  const totalMinutes = bookSummaries.reduce((total, summary) => total + summary.minutes, 0);
  const totalGuidePages = guideTiles.reduce((total, tile) => total + tile.count, 0);

  return (
    <div className="sj-library">
      <header className="sj-library-hero">
        <p className="sj-eyebrow" title={journalNote || undefined}>
          Tales of the Tavern{journalLabel ? ` · ${journalLabel}` : ""}
        </p>
        <h1 className="font-display">{title}</h1>
        <p className="sj-library-lede">{description}</p>
        <button type="button" className="sj-search-launch" onClick={onOpenSearch}>
          <Icon name="Search" className="h-4 w-4" />
          <span>Search the story and the world guide</span>
          <kbd>/</kbd>
        </button>
        <ul className="sj-library-stats" aria-label="Story Journey totals">
          <li><strong>{totalChapters}</strong> chapters</li>
          <li><strong>{formatReadingTime(totalMinutes).replace(" read", "")}</strong> of reading</li>
          <li><strong>{totalGuidePages}</strong> world guide pages</li>
          <li><strong>{totalRead}</strong> of {totalChapters} read</li>
        </ul>
      </header>

      {continueTarget && (
        <section className="sj-continue" aria-label="Continue reading">
          <div className="sj-continue-copy">
            <p className="sj-eyebrow">{continueTarget.fresh ? "Start here" : "Continue reading"}</p>
            <h2 className="font-display">{continueTarget.chapter.title}</h2>
            <p>
              {continueTarget.book.title}
              {continueTarget.book.subtitle && continueTarget.book.shelf === "game" ? ` — ${continueTarget.book.subtitle}` : ""}
              {" · "}Chapter {continueTarget.chapterNumber} of {continueTarget.bookChapterCount}
            </p>
          </div>
          <button type="button" className="sj-button primary" onClick={onContinue}>
            <Icon name="BookOpen" className="h-4 w-4" />
            {continueTarget.fresh ? "Start reading" : "Continue"}
          </button>
        </section>
      )}

      {STORY_SHELVES.map((shelf) => {
        const shelfBooks = bookSummaries.filter((summary) => summary.book.shelf === shelf.id);
        return (
          <section key={shelf.id} className={`sj-shelf sj-shelf-${shelf.id}`} aria-labelledby={`sj-shelf-${shelf.id}`}>
            <header className="sj-shelf-heading">
              <span className="sj-shelf-icon"><Icon name={shelf.icon} className="h-5 w-5" /></span>
              <div>
                <h2 id={`sj-shelf-${shelf.id}`} className="font-display">{shelf.title}</h2>
                <p>{shelf.description}</p>
              </div>
            </header>
            <div className="sj-books">
              {shelfBooks.map((summary) => (
                <StoryBookCard
                  key={summary.book.id}
                  summary={summary}
                  completed={completed}
                  expanded={expandedBooks.includes(summary.book.id)}
                  canEdit={canEdit}
                  onToggle={() => onToggleBook(summary.book.id)}
                  onOpenBook={onOpenBook}
                  onOpenChapter={onOpenChapter}
                  onToggleChapterRead={onToggleChapterRead}
                  onAddChapter={() => onAddChapter(summary.book.id)}
                />
              ))}
            </div>
          </section>
        );
      })}

      <section className="sj-shelf sj-shelf-guide" aria-labelledby="sj-shelf-guide">
        <header className="sj-shelf-heading">
          <span className="sj-shelf-icon"><Icon name="Compass" className="h-5 w-5" /></span>
          <div>
            <h2 id="sj-shelf-guide" className="font-display">World Guide</h2>
            <p>Look up the people, places, factions, magic and creatures the story mentions.</p>
          </div>
          {canEdit && (
            <button type="button" className="sj-button quiet" onClick={onAddCollection}>
              <Icon name="Plus" className="h-4 w-4" /> New collection
            </button>
          )}
        </header>
        <div className="sj-guide-tiles">
          {guideTiles.map((tile) => (
            <button key={tile.id} type="button" className="sj-guide-tile" onClick={() => onOpenCollection(tile.id)}>
              <span className="sj-guide-tile-icon"><Icon name={tile.icon} className="h-5 w-5" /></span>
              <span className="sj-guide-tile-copy">
                <strong>{tile.label}</strong>
                <small>{tile.description}</small>
              </span>
              <b>{tile.count}</b>
            </button>
          ))}
        </div>
      </section>

      {threads.length > 0 && (
        <section className="sj-shelf sj-shelf-threads" aria-labelledby="sj-shelf-threads">
          <header className="sj-shelf-heading">
            <span className="sj-shelf-icon"><Icon name="GitBranch" className="h-5 w-5" /></span>
            <div>
              <h2 id="sj-shelf-threads" className="font-display">Follow a thread</h2>
              <p>Pick a character, place or idea and read only the chapters it runs through.</p>
            </div>
          </header>
          <div className="sj-thread-chips">
            {threads.map((thread) => (
              <button key={thread.term} type="button" onClick={() => onOpenThread(thread.term)}>
                {thread.term}
                <b>{thread.chapterCount}</b>
              </button>
            ))}
          </div>
        </section>
      )}

      <footer className="sj-library-footer">
        <button type="button" className="sj-button quiet" onClick={() => onOpenBook("all")}>
          <Icon name="ScrollText" className="h-4 w-4" />
          Read the complete story in chronological order
        </button>
      </footer>
    </div>
  );
}

function StoryBookCard({
  summary,
  completed,
  expanded,
  canEdit,
  onToggle,
  onOpenBook,
  onOpenChapter,
  onToggleChapterRead,
  onAddChapter
}: {
  summary: StoryBookSummary;
  completed: Set<string>;
  expanded: boolean;
  canEdit: boolean;
  onToggle: () => void;
  onOpenBook: (book: StoryReaderBook, chapterId?: string) => void;
  onOpenChapter: (chapterId: string) => void;
  onToggleChapterRead: (chapterId: string) => void;
  onAddChapter: () => void;
}) {
  const { book, chapters } = summary;
  const empty = chapters.length === 0;
  const progress = empty ? 0 : Math.round((summary.readCount / chapters.length) * 100);
  const started = summary.readCount > 0;
  const listId = `sj-book-chapters-${book.id}`;

  return (
    <article className={`sj-book ${empty ? "is-empty" : ""} ${summary.complete ? "is-complete" : ""}`}>
      <div className="sj-book-spine" aria-hidden="true">
        {book.numeral ? <span className="font-display">{book.numeral}</span> : <Icon name="Landmark" className="h-6 w-6" />}
      </div>
      <div className="sj-book-body">
        <p className="sj-eyebrow">{book.eyebrow}</p>
        <h3 className="font-display">
          {book.title}
          {book.subtitle && <em>{book.subtitle}</em>}
        </h3>
        <p className="sj-book-description">{empty ? book.emptyHint : book.description}</p>
        {!empty && (
          <>
            <p className="sj-book-meta">
              <span>{chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}</span>
              <span>{formatReadingTime(summary.minutes)}</span>
              <span>{summary.complete ? "Finished" : started ? `${summary.readCount} of ${chapters.length} read` : "Not started"}</span>
            </p>
            <div className="sj-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={`${book.title}: ${progress} percent read`}>
              <span style={{ width: `${progress}%` }} />
            </div>
          </>
        )}
      </div>
      <div className="sj-book-actions">
        {!empty && (
          <>
            <button type="button" className="sj-button primary" onClick={() => onOpenBook(book.id, summary.complete ? undefined : summary.nextChapterId)}>
              <Icon name="BookOpen" className="h-4 w-4" />
              {summary.complete ? "Read again" : started ? "Continue" : "Start reading"}
            </button>
            <button type="button" className="sj-button quiet" onClick={onToggle} aria-expanded={expanded} aria-controls={listId}>
              <Icon name={expanded ? "ChevronUp" : "ChevronDown"} className="h-4 w-4" />
              {expanded ? "Hide chapters" : "Chapters"}
            </button>
          </>
        )}
        {empty && canEdit && (
          <button type="button" className="sj-button" onClick={onAddChapter}>
            <Icon name="Plus" className="h-4 w-4" /> Write the first chapter
          </button>
        )}
      </div>
      {!empty && expanded && (
        <ol id={listId} className="sj-book-chapters">
          {chapters.map((chapter, index) => (
            <StoryBookChapterRow
              key={chapter.id}
              chapter={chapter}
              number={index + 1}
              read={completed.has(chapter.id)}
              onOpen={() => onOpenChapter(chapter.id)}
              onToggleRead={() => onToggleChapterRead(chapter.id)}
            />
          ))}
          {canEdit && (
            <li className="sj-book-chapter-add">
              <button type="button" onClick={onAddChapter}>
                <Icon name="Plus" className="h-4 w-4" /> Add a chapter to {book.title}
              </button>
            </li>
          )}
        </ol>
      )}
    </article>
  );
}

function StoryBookChapterRow({
  chapter,
  number,
  read,
  onOpen,
  onToggleRead
}: {
  chapter: StoryJourneyChapterRecord;
  number: number;
  read: boolean;
  onOpen: () => void;
  onToggleRead: () => void;
}) {
  const minutes = readingMinutes(chapterWordCount(chapter));
  return (
    <li className={`sj-book-chapter ${read ? "is-read" : ""}`}>
      <button
        type="button"
        className="sj-read-toggle"
        onClick={onToggleRead}
        aria-pressed={read}
        title={read ? "Mark as unread" : "Mark as read"}
        aria-label={`${read ? "Mark as unread" : "Mark as read"}: ${chapter.title}`}
      >
        {read ? <Icon name="Check" className="h-3.5 w-3.5" /> : <span>{number}</span>}
      </button>
      <button type="button" className="sj-book-chapter-open" onClick={onOpen}>
        <strong>{chapter.title}</strong>
        <small>{chapter.subtitle}</small>
      </button>
      <span className="sj-book-chapter-time">{minutes ? `${minutes} min` : "—"}</span>
    </li>
  );
}
