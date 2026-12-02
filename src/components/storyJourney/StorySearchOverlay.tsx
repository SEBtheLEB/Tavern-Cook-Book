import { useEffect, useMemo, useRef, useState } from "react";
import type { StorySearchResult } from "../../utils/storyJourneyLibrary";
import { Icon } from "../Icon";

interface StorySearchOverlayProps {
  query: string;
  results: StorySearchResult[];
  onQueryChange: (query: string) => void;
  onOpenResult: (result: StorySearchResult) => void;
  onClose: () => void;
}

const groupLabels: Record<"story" | "guide", string> = {
  story: "In the story",
  guide: "In the world guide"
};

/** One search for the whole Story Journey: chapters, sequences and World Guide pages. */
export function StorySearchOverlay({ query, results, onQueryChange, onOpenResult, onClose }: StorySearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const ordered = useMemo(() => [
    ...results.filter((result) => result.kind !== "guide"),
    ...results.filter((result) => result.kind === "guide")
  ], [results]);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-result-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const trimmed = query.trim();
  const storyCount = ordered.filter((result) => result.kind !== "guide").length;

  return (
    <div className="sj-search-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="sj-search"
        role="dialog"
        aria-modal="true"
        aria-label="Search Story Journey"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <label className="sj-search-field">
          <Icon name="Search" className="h-5 w-5" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((current) => Math.min(ordered.length - 1, current + 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((current) => Math.max(0, current - 1));
              } else if (event.key === "Enter" && ordered[activeIndex]) {
                event.preventDefault();
                onOpenResult(ordered[activeIndex]);
              }
            }}
            placeholder="Search chapters, scenes, characters, places…"
            aria-label="Search Story Journey"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" onClick={onClose} aria-label="Close search" title="Close search (Esc)">
            <Icon name="X" className="h-4 w-4" />
          </button>
        </label>

        <div className="sj-search-results" ref={listRef}>
          {trimmed.length < 2 ? (
            <p className="sj-search-hint">Type at least two letters. Results cover every chapter, every sequence and every World Guide page.</p>
          ) : !ordered.length ? (
            <p className="sj-search-hint">Nothing in the story or the world guide matches “{trimmed}”.</p>
          ) : (
            ordered.map((result, index) => {
              const group = result.kind === "guide" ? "guide" : "story";
              const firstOfGroup = index === 0 || (group === "guide" && index === storyCount);
              return (
                <div key={result.id}>
                  {firstOfGroup && <p className="sj-search-group">{groupLabels[group]}</p>}
                  <button
                    type="button"
                    data-result-index={index}
                    className={`sj-search-result ${index === activeIndex ? "active" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => onOpenResult(result)}
                  >
                    <span className="sj-search-result-icon">
                      <Icon name={result.kind === "guide" ? "Compass" : result.kind === "chapter" ? "BookOpen" : "Pilcrow"} className="h-4 w-4" />
                    </span>
                    <span className="sj-search-result-copy">
                      <small>{result.context}</small>
                      <strong>{result.title}</strong>
                      {result.snippet && (
                        <em>
                          {result.snippet.before}
                          {result.snippet.match && <mark>{result.snippet.match}</mark>}
                          {result.snippet.after}
                        </em>
                      )}
                    </span>
                  </button>
                </div>
              );
            })
          )}
        </div>

        <footer className="sj-search-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>Esc</kbd> close</span>
        </footer>
      </section>
    </div>
  );
}
