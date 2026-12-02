import { useState } from "react";
import type { ImageFitSettings } from "../../types";
import { imageFitToStyle } from "../../utils/imageFit";
import { DriveAwareImage } from "../DriveAwareImage";
import { Icon } from "../Icon";

export interface StoryGuideCard {
  id: string;
  title: string;
  eyebrow: string;
  summary: string;
  imageUrl: string;
  imageFit?: ImageFitSettings;
  /** A page written directly in the World Guide (editable here), as opposed to one drawn from another Cook Book module. */
  custom: boolean;
}

interface StoryGuideCollectionPageProps {
  label: string;
  description: string;
  icon: string;
  cards: StoryGuideCard[];
  hiddenCount: number;
  canEdit: boolean;
  /** False for a built-in section that has no saved collection record yet. */
  editable: boolean;
  addLabel: string;
  onOpenCard: (id: string) => void;
  onAddPage: () => void;
  onEditCollection: () => void;
  onDeleteCollection: () => void;
  onRestoreHidden: () => void;
  onEditCard: (id: string) => void;
  onRemoveCard: (id: string) => void;
}

/** One World Guide collection as a browsable page: every topic as a card, with a filter. */
export function StoryGuideCollectionPage({
  label,
  description,
  icon,
  cards,
  hiddenCount,
  canEdit,
  editable,
  addLabel,
  onOpenCard,
  onAddPage,
  onEditCollection,
  onDeleteCollection,
  onRestoreHidden,
  onEditCard,
  onRemoveCard
}: StoryGuideCollectionPageProps) {
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const visibleCards = needle
    ? cards.filter((card) => `${card.title} ${card.eyebrow} ${card.summary}`.toLowerCase().includes(needle))
    : cards;

  return (
    <div className="sj-collection">
      <header className="sj-collection-hero">
        <span className="sj-shelf-icon"><Icon name={icon} className="h-6 w-6" /></span>
        <div>
          <p className="sj-eyebrow">World Guide</p>
          <h1 className="font-display">{label}</h1>
          <p>{description}</p>
        </div>
      </header>

      <div className="sj-collection-tools">
        <label className="sj-collection-filter">
          <Icon name="Search" className="h-4 w-4" />
          <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder={`Filter ${cards.length} ${cards.length === 1 ? "page" : "pages"}`} aria-label={`Filter ${label}`} />
          {filter && (
            <button type="button" onClick={() => setFilter("")} aria-label="Clear filter" title="Clear filter">
              <Icon name="X" className="h-3.5 w-3.5" />
            </button>
          )}
        </label>
        {canEdit && editable && (
          <div className="sj-collection-actions">
            <button type="button" className="sj-button" onClick={onAddPage}>
              <Icon name="Plus" className="h-4 w-4" /> {addLabel}
            </button>
            <button type="button" className="sj-button quiet" onClick={onEditCollection}>
              <Icon name="Edit3" className="h-4 w-4" /> Edit collection
            </button>
            {hiddenCount > 0 && (
              <button type="button" className="sj-button quiet" onClick={onRestoreHidden} title="Bring back pages that were removed from this collection">
                <Icon name="Undo2" className="h-4 w-4" /> Restore {hiddenCount} hidden
              </button>
            )}
            <button type="button" className="sj-button quiet danger" onClick={onDeleteCollection}>
              <Icon name="Trash2" className="h-4 w-4" /> Delete
            </button>
          </div>
        )}
      </div>

      {visibleCards.length ? (
        <ul className="sj-collection-grid">
          {visibleCards.map((card) => (
            <li key={card.id} className="sj-guide-card">
              <button type="button" className="sj-guide-card-open" onClick={() => onOpenCard(card.id)}>
                <span className="sj-guide-card-art">
                  {card.imageUrl ? (
                    <DriveAwareImage src={card.imageUrl} alt="" loading="lazy" draggable={false} style={imageFitToStyle(card.imageFit)} />
                  ) : (
                    <Icon name={icon} className="h-6 w-6" />
                  )}
                </span>
                <span className="sj-guide-card-copy">
                  <small>{card.eyebrow}</small>
                  <strong>{card.title}</strong>
                  <em>{card.summary || "No summary written yet."}</em>
                </span>
              </button>
              {canEdit && editable && (
                <span className="sj-guide-card-actions">
                  {card.custom && (
                    <button type="button" onClick={() => onEditCard(card.id)} title={`Edit ${card.title}`} aria-label={`Edit ${card.title}`}>
                      <Icon name="Edit3" className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button type="button" onClick={() => onRemoveCard(card.id)} title={`Remove ${card.title} from this collection`} aria-label={`Remove ${card.title} from this collection`}>
                    <Icon name="Trash2" className="h-3.5 w-3.5" />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="sj-collection-empty">
          {cards.length ? `No pages match “${filter.trim()}”.` : "This collection has no pages yet."}
        </p>
      )}
    </div>
  );
}
