'use client';

import { useState } from 'react';
import {
  isMigrationPending,
  MIGRATION_PENDING,
  useKitSubtitleStyle,
  useSubtitleActions,
  useSubtitleStyles,
} from '../hooks/useSubtitles';
import { Select } from '@/common/ui';
import styles from '../styles/Subtitles.module.css';

const COPY = {
  label: 'Estilo de subtítulos',
  none: 'Clásico con la fuente del kit',
  hint: 'Lo usan los videos con este kit que no eligieron un estilo. Se guarda al elegirlo.',
  saved: 'Estilo del kit guardado.',
};

/** «Estilo de subtítulos» of a brand kit; saved on change (its own endpoint). */
export function KitSubtitleStyleField({ kitId }: { kitId: string }) {
  const current = useKitSubtitleStyle(kitId);
  const list = useSubtitleStyles();
  const actions = useSubtitleActions();
  const [message, setMessage] = useState<string | null>(null);
  if (isMigrationPending(current.error) || isMigrationPending(list.error))
    return <p className={styles.hint}>{MIGRATION_PENDING}</p>;
  const id = `kit-subtitle-style-${kitId}`;
  return (
    <div className={styles.control}>
      <Select
        id={id}
        label={COPY.label}
        value={current.data?.styleId ?? ''}
        options={[
          { value: '', label: COPY.none },
          ...(list.data ?? []).map(style => ({ value: style.id, label: style.name })),
        ]}
        disabled={!current.isSuccess || actions.setKitStyle.isPending}
        onChange={event =>
          actions.setKitStyle.mutate(
            { kitId, styleId: event.target.value || null },
            {
              onSuccess: () => setMessage(COPY.saved),
              onError: error => setMessage(error.message),
            },
          )
        }
      />
      <span className={styles.hint} role="status">
        {message ?? COPY.hint}
      </span>
    </div>
  );
}
