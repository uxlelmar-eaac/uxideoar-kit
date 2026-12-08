'use client';

import { useState } from 'react';
import { HiOutlineClock } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Input, Skeleton } from '@/common/ui';
import type { StoryboardDetail } from '../api/storyboards.api';
import { useStoryboardActions, useStoryboardVersions } from '../hooks/useStoryboard';
import { STORYBOARD_VERSION_ORIGIN_LABEL } from '../lib/storyboardLabels';
import styles from '../styles/Storyboard.module.css';

const COPY = {
  label: 'Nombre de la versión (opcional)',
  save: 'Guardar versión',
  list: 'Versiones guardadas',
  empty: 'Todavía no hay versiones. Regenerar todas o traer el guion guarda una antes de cambiar nada.',
  restore: 'Restaurar',
  detail: (scenes: number, illustrated: number) => `${scenes} escenas · ${illustrated} con imagen`,
};

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** Saved states of the scenes (texts, images and settings), restorable at any time. */
export function StoryboardVersionsView({
  storyboardId,
  beforeSave,
  onRestored,
  onError,
  disabled,
}: {
  storyboardId: string;
  /** Writes pending edits first, so the version holds what is on screen. */
  beforeSave: () => Promise<void>;
  onRestored: (storyboard: StoryboardDetail) => void;
  onError: (error: Error) => void;
  disabled: boolean;
}) {
  const versions = useStoryboardVersions(storyboardId, true);
  const { saveVersion, restore } = useStoryboardActions(storyboardId);
  const [label, setLabel] = useState('');

  return (
    <div className={styles.stack}>
      <form
        className={styles.addForm}
        onSubmit={(event) => {
          event.preventDefault();
          void beforeSave()
            .then(() => saveVersion.mutateAsync(label.trim() || undefined))
            .then(() => setLabel(''))
            .catch(onError);
        }}
      >
        <Input
          label={COPY.label}
          hideLabel
          placeholder={COPY.label}
          value={label}
          maxLength={80}
          onChange={(event) => setLabel(event.target.value)}
        />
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
              subtitle={`${STORYBOARD_VERSION_ORIGIN_LABEL[version.origin] ?? version.origin} · ${formatDate(version.createdAt)} · ${COPY.detail(version.sceneCount, version.illustratedCount)}`}
              suffix={
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  loading={restore.isPending && restore.variables === version.id}
                  onClick={() => restore.mutate(version.id, { onSuccess: onRestored, onError })}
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
