'use client';

import { Badge, Checkbox, Chip, IconButton } from '@/common/ui';
import {
  HiOutlineAdjustmentsHorizontal,
  HiOutlineMusicalNote,
  HiOutlineStar,
  HiOutlineTrash,
  HiStar,
} from 'react-icons/hi2';
import type { LibraryAsset } from '../api/assets.api';
import { formatSize, isClip, isMusic, ORIGIN_LABEL } from '../lib/libraryView';
import styles from '../styles/AssetCard.module.css';
import { DRAG_TYPE } from './LibrarySidebar';

interface Props {
  asset: LibraryAsset;
  selected: boolean;
  /** Ids dragged with this card: the whole selection when the card is part of it. */
  dragIds: () => number[];
  busy: boolean;
  onSelect: (id: number) => void;
  onFavorite: (asset: LibraryAsset) => void;
  onEdit: (asset: LibraryAsset) => void;
  onDelete: (asset: LibraryAsset) => void;
  onTag: (tag: string) => void;
}

const MAX_CARD_TAGS = 3;

/** One file: preview, short name, where it is used and its tags. */
export default function AssetCard({ asset, selected, dragIds, busy, onSelect, onFavorite, onEdit, onDelete, onTag }: Props) {
  const use = asset.usage.find(candidate => !candidate.variant) ?? asset.usage[0];
  const tags = [...new Set([...asset.tags, ...asset.autoTags])].slice(0, MAX_CARD_TAGS);

  return (
    <li
      className={styles.card}
      data-selected={selected || undefined}
      draggable
      onDragStart={event => {
        event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(dragIds()));
        event.dataTransfer.effectAllowed = 'move';
      }}
    >
      <div className={styles.preview}>
        {isMusic(asset) ? (
          <div className={styles.audio}>
            <HiOutlineMusicalNote aria-hidden />
            {/* The file needs the session cookie, so it plays right here. */}
            <audio className={styles.player} controls preload="none" src={asset.url} />
          </div>
        ) : isClip(asset) ? (
          <video className={styles.image} controls muted preload="metadata" src={asset.url} />
        ) : (
          // Served with the session cookie: there is no public URL.
          <img alt={asset.title} className={styles.image} src={asset.url} loading="lazy" draggable={false} />
        )}
        <div className={styles.check}>
          <Checkbox
            checked={selected}
            label={<span className={styles.srOnly}>Seleccionar {asset.title}</span>}
            onChange={() => onSelect(asset.id)}
          />
        </div>
        <IconButton
          className={styles.star}
          aria-pressed={asset.favorite}
          aria-label={asset.favorite ? `Quitar ${asset.title} de favoritos` : `Marcar ${asset.title} como favorito`}
          icon={asset.favorite ? <HiStar /> : <HiOutlineStar />}
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => onFavorite(asset)}
        />
      </div>

      <div className={styles.body}>
        <span className={styles.title} title={asset.customTitle ? asset.title : `${asset.title} (nombre automático)`}>
          {asset.title}
        </span>
        <span className={styles.meta}>
          <Badge tone={asset.origin === 'upload' ? 'neutral' : 'accent'}>{ORIGIN_LABEL[asset.origin] ?? asset.origin}</Badge>
          {asset.duplicateOf !== null && <Badge tone="warning">Repetido</Badge>}
          <span className={styles.size}>{formatSize(asset.byteSize)}</span>
        </span>
        <span className={styles.usage} title={asset.usage.map(item => `${item.title} · ${item.detail}`).join('\n')}>
          {use
            ? `${use.title} · ${use.detail}${asset.usage.length > 1 ? ` (+${asset.usage.length - 1})` : ''}`
            : 'Sin usar todavía'}
        </span>
        {tags.length > 0 && (
          <span className={styles.tags}>
            {tags.map(tag => (
              <Chip key={tag} className={styles.tag} onClick={() => onTag(tag)}>
                #{tag}
              </Chip>
            ))}
          </span>
        )}
      </div>

      <div className={styles.actions}>
        <IconButton
          aria-label={`Organizar ${asset.title}`}
          icon={<HiOutlineAdjustmentsHorizontal />}
          size="sm"
          variant="ghost"
          onClick={() => onEdit(asset)}
        />
        <IconButton
          aria-label={`Borrar ${asset.title}`}
          icon={<HiOutlineTrash />}
          size="sm"
          variant="danger"
          disabled={busy}
          onClick={() => onDelete(asset)}
        />
      </div>
    </li>
  );
}
