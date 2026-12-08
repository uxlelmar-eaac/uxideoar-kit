'use client';

import { Button, Input, Select } from '@/common/ui';
import { useState } from 'react';
import type { AssetFolder, BulkAssetRequest } from '../api/assets.api';
import { parseTags } from '../lib/libraryView';
import styles from '../styles/AssetLibrary.module.css';

interface Props {
  count: number;
  visibleCount: number;
  folders: readonly AssetFolder[];
  busy: boolean;
  onAction: (request: Omit<BulkAssetRequest, 'ids'>) => void;
  onSelectAll: () => void;
  onClear: () => void;
}

const NO_FOLDER = '~none';

/** What can be done to the selected files at once. */
export default function LibraryBulkBar({ count, visibleCount, folders, busy, onAction, onSelectAll, onClear }: Props) {
  const [tags, setTags] = useState('');
  const parsed = parseTags(tags);

  return (
    <div className={styles.bulk} role="region" aria-label="Acciones para la selección">
      <span className={styles.bulkCount}>
        {count} {count === 1 ? 'seleccionado' : 'seleccionados'}
      </span>
      {count < visibleCount && (
        <Button size="sm" variant="ghost" onClick={onSelectAll}>
          Seleccionar los {visibleCount}
        </Button>
      )}
      <div className={styles.bulkSelect}>
        <Select
          label="Mover a carpeta"
          hideLabel
          value=""
          disabled={busy}
          options={[
            { value: '', label: 'Mover a…' },
            { value: NO_FOLDER, label: 'Sin carpeta' },
            ...folders.map(folder => ({ value: folder.id, label: folder.name })),
          ]}
          onChange={event => {
            const value = event.target.value;
            if (value) onAction({ action: 'move', folderId: value === NO_FOLDER ? null : value });
          }}
        />
      </div>
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => onAction({ action: 'favorite' })}>
        Favorito
      </Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAction({ action: 'unfavorite' })}>
        Quitar favorito
      </Button>
      <form
        className={styles.bulkTags}
        onSubmit={event => {
          event.preventDefault();
          if (parsed.length === 0) return;
          onAction({ action: 'tag', tags: parsed });
          setTags('');
        }}
      >
        <div className={styles.bulkInput}>
          <Input
            label="Etiquetas para la selección"
            hideLabel
            placeholder="etiqueta, otra"
            value={tags}
            onChange={event => setTags(event.target.value)}
          />
        </div>
        <Button size="sm" variant="secondary" type="submit" disabled={busy || parsed.length === 0}>
          Etiquetar
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy || parsed.length === 0}
          onClick={() => {
            onAction({ action: 'untag', tags: parsed });
            setTags('');
          }}
        >
          Quitar
        </Button>
      </form>
      <Button
        size="sm"
        variant="danger"
        disabled={busy}
        onClick={() => {
          if (window.confirm(`¿Borrar ${count} ${count === 1 ? 'archivo' : 'archivos'}? No se puede deshacer.`)) {
            onAction({ action: 'delete' });
          }
        }}
      >
        Borrar
      </Button>
      <Button size="sm" variant="ghost" onClick={onClear}>
        Deseleccionar
      </Button>
    </div>
  );
}
