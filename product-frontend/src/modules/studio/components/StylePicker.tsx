import { IconButton } from '@/common/ui';
import { HiXMark } from 'react-icons/hi2';
import type { StyleCard } from '../api/styles.api';
import { STUDIO_SECTIONS } from '../lib/studioSections';
import { renderStyleIcon } from '../lib/styleIcons';
import styles from '../styles/StudioStart.module.css';

/** Short stage names a style card goes through, in Spanish and without repeats. */
function stageSummary(card: StyleCard): string {
  const labels = (card.stages ?? []).flatMap(stage => {
    const section = STUDIO_SECTIONS.find(item => item.readyKeys.includes(stage.readyKey));
    return section ? [section.label] : [];
  });
  return [...new Set(labels)].join(' · ');
}

/** Start step 1: the style cards as a grid; picking one moves to the topic step. */
export default function StylePicker({
  cards,
  styleId,
  onPick,
  onDelete,
}: {
  cards: readonly StyleCard[];
  styleId: string;
  onPick: (styleId: string) => void;
  onDelete?: (styleId: string) => void;
}) {
  return (
    <ul aria-label="Estilos" className={styles.styleGrid}>
      {cards.map(card => {
        const stages = stageSummary(card);
        return (
          <li className={styles.styleItem} key={card.id}>
            <button
              aria-current={card.id === styleId ? 'true' : undefined}
              className={styles.styleCard}
              onClick={() => onPick(card.id)}
              type="button"
            >
              <span aria-hidden className={styles.styleIcon}>
                {renderStyleIcon(card.icon)}
              </span>
              <span className={styles.styleName}>{card.title}</span>
              <span className={styles.styleDescription}>{card.description}</span>
              {stages && <span className={styles.styleStages}>{stages}</span>}
            </button>
            {card.owned && onDelete ? (
              <IconButton
                aria-label={`Borrar estilo ${card.title}`}
                className={styles.styleDelete}
                icon={<HiXMark />}
                onClick={() => onDelete(card.id)}
                size="sm"
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
