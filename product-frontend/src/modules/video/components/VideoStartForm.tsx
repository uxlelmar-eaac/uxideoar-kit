'use client';

import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { Button, Input } from '@/common/ui';
import { useCreateVideo } from '../hooks/useVideo';
import { videoHref } from '../lib/videoLabels';
import {
  EMPTY_VIDEO_START_SELECTION,
  hasVideoScriptSource,
  type VideoStartSelection,
} from '../lib/videoStartSelection';
import styles from '../styles/VideoList.module.css';
import { VideoStartPickers } from './VideoStartPickers';

const COPY = {
  heading: 'Crear un video',
  intro: 'Elige qué toma el video de lo que ya generaste. Solo el guion es obligatorio; lo demás puedes cambiarlo después en el taller.',
  titleLabel: 'Título (opcional)',
  titlePlaceholder: 'Ej. El ajolote en 60 segundos',
  start: 'Crear video',
  starting: 'Creando…',
  needScript: 'Elige un guion, o un proyecto de escenas que ya tenga guion.',
};

/** Starts a video by picking what it takes from each independent studio tool. */
export function VideoStartForm() {
  const router = useRouter();
  const create = useCreateVideo();
  const [selection, setSelection] = useState<VideoStartSelection>(EMPTY_VIDEO_START_SELECTION);
  const [formError, setFormError] = useState<string | null>(null);

  const changeSelection = (patch: Partial<VideoStartSelection>) => {
    setSelection((current) => ({ ...current, ...patch }));
    setFormError(null);
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!hasVideoScriptSource(selection)) return setFormError(COPY.needScript);
    create.mutate(selection, { onSuccess: (video) => router.push(videoHref(video.id)) });
  };

  return (
    <form className={styles.start} onSubmit={submit}>
      <h2 className={styles.heading}>{COPY.heading}</h2>
      <p className={styles.hint}>{COPY.intro}</p>
      <VideoStartPickers selection={selection} onChange={changeSelection} />
      <div className={styles.startRow}>
        <Input
          label={COPY.titleLabel}
          value={selection.title}
          maxLength={120}
          placeholder={COPY.titlePlaceholder}
          onChange={(event) => changeSelection({ title: event.target.value })}
        />
        <Button type="submit" size="lg" loading={create.isPending} loadingLabel={COPY.starting}>
          {COPY.start}
        </Button>
      </div>
      {(formError || create.error) && (
        <p role="alert" className={styles.error}>
          {formError ?? create.error?.message}
        </p>
      )}
    </form>
  );
}
