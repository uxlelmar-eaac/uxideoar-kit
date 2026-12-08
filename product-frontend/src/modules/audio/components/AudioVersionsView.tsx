'use client';

import { useState } from 'react';
import { HiOutlineClock } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Input, Skeleton } from '@/common/ui';
import { useAudioTrackActions, useAudioVersions } from '../hooks/useAudioTrack';
import { VERSION_ORIGIN_LABEL } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';

const COPY = {
  label: 'Nombre de la versión (opcional)',
  save: 'Guardar versión',
  list: 'Versiones guardadas',
  empty: 'Todavía no hay versiones. «Generar todo» guarda una antes de empezar.',
  restore: 'Restaurar',
  detail: (blocks: number, effects: number, music: boolean) =>
    [`${blocks} bloques`, effects > 0 ? `${effects} efectos` : null, music ? 'con música' : null].filter(Boolean).join(' · '),
};

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** Saved states of the track (texts, chosen takes, music, effects, mix and voice), restorable at any time. */
export function AudioVersionsView({ trackId, onError, disabled }: { trackId: string; onError: (error: Error) => void; disabled: boolean }) {
  const versions = useAudioVersions(trackId, true);
  const { saveVersion, restore } = useAudioTrackActions(trackId);
  const [label, setLabel] = useState('');

  return (
    <div className={styles.stack}>
      <form
        className={styles.addForm}
        onSubmit={(event) => {
          event.preventDefault();
          saveVersion.mutate(label.trim() || undefined, { onSuccess: () => setLabel(''), onError });
        }}
      >
        <Input label={COPY.label} hideLabel placeholder={COPY.label} value={label} maxLength={80} onChange={(event) => setLabel(event.target.value)} />
        <Button type="submit" variant="secondary" loading={saveVersion.isPending} disabled={disabled}>
          {COPY.save}
        </Button>
      </form>
      {versions.isLoading && <Skeleton variant="block" height="8rem" />}
      {versions.data?.length === 0 && <p className={styles.hint}>{COPY.empty}</p>}
      {versions.data && versions.data.length > 0 && (
        <BoxedList title={COPY.list}>
          {versions.data.map((version) => (
            <ActionRow
              key={version.id}
              prefix={<HiOutlineClock size={20} />}
              title={version.label}
              subtitle={`${VERSION_ORIGIN_LABEL[version.origin] ?? version.origin} · ${formatDate(version.createdAt)} · ${COPY.detail(version.blockCount, version.effectCount, version.hasMusic)}`}
              suffix={
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  loading={restore.isPending && restore.variables === version.id}
                  onClick={() => restore.mutate(version.id, { onError })}
                >
                  {COPY.restore}
                </Button>
              }
            />
          ))}
        </BoxedList>
      )}
    </div>
  );
}
