import { useEffect, useMemo, useRef, useState } from "react";
import type { StoryJourneyChapterRecord } from "../../types";
import {
  STORY_BOOKS,
  chapterWordCount,
  readingMinutes,
  storyChapterScope,
  type StoryBookDefinition,
  type StoryBookId
} from "../../utils/storyJourneyLibrary";
import { Icon } from "../Icon";
import type { StoryLibraryGuideTile } from "./StoryLibraryHome";

export interface StoryRailGroup {
  book: StoryBookDefinition;
  chapters: StoryJourneyChapterRecord[];
}

interface StoryBookRailProps {
  collapsed: boolean;
  heading: string;
  eyebrow: string;
  groups: StoryRailGroup[];
  activeChapterId: string;
  completedChapterIds: string[];
  showSequences: boolean;
  canEdit: boolean;
  threadFilter: string;
  guideTiles: StoryLibraryGuideTile[];
  onToggleCollapsed: () => void;
  onClearThread: () => void;
  onOpenChapter: (chapterId: string, pageId?: string) => void;
  onToggleRead: (chapterId: string) => void;
  onEditChapter: (chapterId: string) => void;
  onMoveChapter: (chapterId: string, direction: -1 | 1) => void;
  onMoveChapterToBook: (chapterId: string, book: StoryBookId) => void;
  onChapterImages: (chapterId: string) => void;
  onDeleteChapter: (chapterId: string) => void;
  onAddChapter: (book: StoryBookId) => void;
  onOpenCollection: (sectionId: string) => void;
}

/** The reader's left column for a book: its contents, what has been read, and (for editors) how it is arranged. */
export function StoryBookRail({
  collapsed,
  heading,
  eyebrow,
  groups,
  activeChapterId,
  completedChapterIds,
  showSequences,
  canEdit,
  threadFilter,
  guideTiles,
  onToggleCollapsed,
  onClearThread,
  onOpenChapter,
  onToggleRead,
  onEditChapter,
  onMoveChapter,
  onMoveChapterToBook,
  onChapterImages,
  onDeleteChapter,
  onAddChapter,
  onOpenCollection
}: StoryBookRailProps) {
  const [menuChapterId, setMenuChapterId] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const completed = useMemo(() => new Set(completedChapterIds), [completedChapterIds]);
  const allChapters = groups.flatMap((group) => group.chapters);
  const readCount = allChapters.filter((chapter) => completed.has(chapter.id)).length;
  const minutesLeft = allChapters
    .filter((chapter) => !completed.has(chapter.id))
    .reduce((total, chapter) => total + readingMinutes(chapterWordCount(chapter)), 0);
  const progress = allChapters.length ? Math.round((readCount / allChapters.length) * 100) : 0;

  useEffect(() => {
    if (!menuChapterId) return;
    const close = (event: MouseEvent) => {
      if (!(event.target as HTMLElement | null)?.closest(".sj-rail-menu, .sj-rail-menu-button")) setMenuChapterId("");
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuChapterId("");
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuChapterId]);

  // Keep the chapter being read in view inside the rail without moving the page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(".sj-rail-chapter.active");
    if (!list || !row) return;
    const top = row.offsetTop - list.offsetTop;
    if (top < list.scrollTop + 8 || top + row.offsetHeight > list.scrollTop + list.clientHeight - 8) {
      list.scrollTo({ top: Math.max(0, top - list.clientHeight / 3) });
    }
  }, [activeChapterId]);

  if (collapsed) {
    return (
      <aside className="sj-rail collapsed">
        <button type="button" className="sj-rail-expand" onClick={onToggleCollapsed} title="Show contents" aria-label="Show contents">
          <Icon name="PanelLeftOpen" className="h-4 w-4" />
          <span>Contents</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="sj-rail" aria-label="Contents">
      <header className="sj-rail-heading">
        <div>
          <p className="sj-eyebrow">{eyebrow}</p>
          <strong>{heading}</strong>
        </div>
        <button type="button" onClick={onToggleCollapsed} title="Hide contents" aria-label="Hide contents">
          <Icon name="PanelLeftClose" className="h-4 w-4" />
        </button>
      </header>

      {allChapters.length > 0 && (
        <div className="sj-rail-progress">
          <div className="sj-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} aria-label={`${progress} percent read`}>
            <span style={{ width: `${progress}%` }} />
          </div>
          <p>
            {readCount} of {allChapters.length} read
            {minutesLeft > 0 ? ` · ${minutesLeft} min left` : readCount ? " · finished" : ""}
          </p>
        </div>
      )}

      {threadFilter && (
        <div className="sj-rail-filter">
          <span><Icon name="GitBranch" className="h-3.5 w-3.5" /> Thread: <strong>{threadFilter}</strong></span>
          <button type="button" onClick={onClearThread} title="Show every chapter" aria-label="Clear thread filter">
            <Icon name="X" className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="sj-rail-scroll" ref={listRef}>
        {groups.map((group) => (
          <section key={group.book.id} className="sj-rail-group">
            {groups.length > 1 && <h3>{group.book.title}{group.book.subtitle && group.book.shelf === "game" ? ` — ${group.book.subtitle}` : ""}</h3>}
            <ol>
              {group.chapters.map((chapter, index) => {
                const active = chapter.id === activeChapterId;
                const read = completed.has(chapter.id);
                const bookId = storyChapterScope(chapter);
                return (
                  <li key={chapter.id} className={`sj-rail-chapter ${active ? "active" : ""} ${read ? "is-read" : ""}`}>
                    <div className="sj-rail-chapter-row">
                      <button
                        type="button"
                        className="sj-read-toggle"
                        onClick={() => onToggleRead(chapter.id)}
                        aria-pressed={read}
                        title={read ? "Mark as unread" : "Mark as read"}
                        aria-label={`${read ? "Mark as unread" : "Mark as read"}: ${chapter.title}`}
                      >
                        {read ? <Icon name="Check" className="h-3.5 w-3.5" /> : <span>{index + 1}</span>}
                      </button>
                      <button type="button" className="sj-rail-chapter-open" onClick={() => onOpenChapter(chapter.id)} aria-current={active ? "true" : undefined}>
                        {chapter.title}
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          className="sj-rail-menu-button"
                          onClick={() => setMenuChapterId((current) => current === chapter.id ? "" : chapter.id)}
                          aria-haspopup="menu"
                          aria-expanded={menuChapterId === chapter.id}
                          title={`Arrange or edit ${chapter.title}`}
                          aria-label={`Arrange or edit ${chapter.title}`}
                        >
                          <Icon name="MoreHorizontal" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                    {canEdit && menuChapterId === chapter.id && (
                      <div className="sj-rail-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => { setMenuChapterId(""); onEditChapter(chapter.id); }}>
                          <Icon name="Edit3" className="h-4 w-4" /> Edit chapter
                        </button>
                        <button type="button" role="menuitem" onClick={() => { setMenuChapterId(""); onChapterImages(chapter.id); }}>
                          <Icon name="Image" className="h-4 w-4" /> Cover and images
                        </button>
                        <button type="button" role="menuitem" disabled={index === 0} onClick={() => onMoveChapter(chapter.id, -1)}>
                          <Icon name="ArrowUp" className="h-4 w-4" /> Move up
                        </button>
                        <button type="button" role="menuitem" disabled={index === group.chapters.length - 1} onClick={() => onMoveChapter(chapter.id, 1)}>
                          <Icon name="ArrowDown" className="h-4 w-4" /> Move down
                        </button>
                        <p>Move to another book</p>
                        {STORY_BOOKS.filter((book) => book.id !== bookId).map((book) => (
                          <button key={book.id} type="button" role="menuitem" onClick={() => { setMenuChapterId(""); onMoveChapterToBook(chapter.id, book.id); }}>
                            <Icon name="MoveRight" className="h-4 w-4" /> {book.title}
                          </button>
                        ))}
                        <button type="button" role="menuitem" className="danger" onClick={() => { setMenuChapterId(""); onDeleteChapter(chapter.id); }}>
                          <Icon name="Trash2" className="h-4 w-4" /> Delete chapter
                        </button>
                      </div>
                    )}
                    {active && showSequences && chapter.pages.length > 1 && (
                      <ol className="sj-rail-sequences">
                        {chapter.pages.map((page, pageIndex) => (
                          <li key={page.id || `${chapter.id}-${pageIndex}`}>
                            <button type="button" onClick={() => onOpenChapter(chapter.id, page.id || `${chapter.id}-page-${pageIndex + 1}`)}>
                              {page.title}
                            </button>
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                );
              })}
            </ol>
            {!group.chapters.length && <p className="sj-rail-empty">{threadFilter ? "No chapters on this thread." : group.book.emptyHint}</p>}
            {canEdit && !threadFilter && (
              <button type="button" className="sj-rail-add" onClick={() => onAddChapter(group.book.id)}>
                <Icon name="Plus" className="h-4 w-4" /> Add chapter
              </button>
            )}
          </section>
        ))}

        <StoryRailGuideLinks tiles={guideTiles} onOpenCollection={onOpenCollection} />
      </div>
    </aside>
  );
}

export interface StoryGuideRailItem {
  id: string;
  title: string;
  eyebrow: string;
}

interface StoryGuideRailProps {
  collapsed: boolean;
  sectionId: string;
  sectionLabel: string;
  items: StoryGuideRailItem[];
  activeItemId: string;
  guideTiles: StoryLibraryGuideTile[];
  onToggleCollapsed: () => void;
  onOpenItem: (itemId: string) => void;
  onOpenCollection: (sectionId: string) => void;
}

/** The reader's left column for a World Guide page: the other pages of the same collection. */
export function StoryGuideRail({
  collapsed,
  sectionId,
  sectionLabel,
  items,
  activeItemId,
  guideTiles,
  onToggleCollapsed,
  onOpenItem,
  onOpenCollection
}: StoryGuideRailProps) {
  const [filter, setFilter] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const needle = filter.trim().toLowerCase();
  const visibleItems = needle ? items.filter((item) => `${item.title} ${item.eyebrow}`.toLowerCase().includes(needle)) : items;

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(".sj-rail-topic.active")?.scrollIntoView({ block: "nearest" });
  }, [activeItemId]);

  if (collapsed) {
    return (
      <aside className="sj-rail collapsed">
        <button type="button" className="sj-rail-expand" onClick={onToggleCollapsed} title="Show this collection" aria-label="Show this collection">
          <Icon name="PanelLeftOpen" className="h-4 w-4" />
          <span>{sectionLabel}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className="sj-rail" aria-label={`${sectionLabel} pages`}>
      <header className="sj-rail-heading">
        <div>
          <p className="sj-eyebrow">World Guide</p>
          <button type="button" className="sj-rail-heading-link" onClick={() => onOpenCollection(sectionId)} title={`See all of ${sectionLabel}`}>
            {sectionLabel}
          </button>
        </div>
        <button type="button" onClick={onToggleCollapsed} title="Hide this list" aria-label="Hide this list">
          <Icon name="PanelLeftClose" className="h-4 w-4" />
        </button>
      </header>
      {items.length > 8 && (
        <label className="sj-rail-search">
          <Icon name="Search" className="h-3.5 w-3.5" />
          <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={`Filter ${sectionLabel.toLowerCase()}`} aria-label={`Filter ${sectionLabel}`} />
        </label>
      )}
      <div className="sj-rail-scroll" ref={listRef}>
        <ol className="sj-rail-topics">
          {visibleItems.map((item) => (
            <li key={item.id} className={`sj-rail-topic ${item.id === activeItemId ? "active" : ""}`}>
              <button type="button" onClick={() => onOpenItem(item.id)} aria-current={item.id === activeItemId ? "true" : undefined}>
                <strong>{item.title}</strong>
                <small>{item.eyebrow}</small>
              </button>
            </li>
          ))}
        </ol>
        {!visibleItems.length && <p className="sj-rail-empty">No pages match.</p>}
        <StoryRailGuideLinks tiles={guideTiles.filter((tile) => tile.id !== sectionId)} onOpenCollection={onOpenCollection} heading="Other collections" />
      </div>
    </aside>
  );
}

function StoryRailGuideLinks({
  tiles,
  heading = "World Guide",
  onOpenCollection
}: {
  tiles: StoryLibraryGuideTile[];
  heading?: string;
  onOpenCollection: (sectionId: string) => void;
}) {
  if (!tiles.length) return null;
  return (
    <nav className="sj-rail-guide" aria-label={heading}>
      <h3>{heading}</h3>
      {tiles.map((tile) => (
        <button key={tile.id} type="button" onClick={() => onOpenCollection(tile.id)}>
          <Icon name={tile.icon} className="h-4 w-4" />
          <span>{tile.label}</span>
          <b>{tile.count}</b>
        </button>
      ))}
    </nav>
  );
}
