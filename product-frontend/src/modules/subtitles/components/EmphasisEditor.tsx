'use client';

import { useEffect, useState } from 'react';
import { Button, Chip } from '@/common/ui';
import { splitWords, type SubtitleCue } from '@/shared/subtitle-style';
import type { EmphasisMarks } from '../api/subtitles.api';
import { useEmphasis, useSubtitleActions } from '../hooks/useSubtitles';
import styles from '../styles/Subtitles.module.css';

const COPY = {
  title: 'Palabras clave',
  hint: 'Haz clic en una palabra para marcarla o desmarcarla. El estilo decide cómo se resaltan.',
  ai: 'Marcar palabras clave',
  aiBusy: 'Marcando…',
  aiDone: (cached?: boolean) =>
    cached
      ? 'Palabras clave listas (sin volver a llamar a la IA).'
      : 'La IA marcó las palabras clave.',
  save: 'Guardar marcas',
  saved: 'Marcas guardadas. Reaplica para verlas en el video.',
  show: 'Ver',
  styleOff: 'El estilo de este tramo no resalta palabras clave: actívalo en el editor del estilo.',
};

export const toggleMark = (marks: EmphasisMarks, cue: number, word: number): EmphasisMarks => {
  const current = marks[cue] ?? [];
  const next = current.includes(word)
    ? current.filter(index => index !== word)
    : [...current, word].sort((a, b) => a - b);
  const copy = { ...marks };
  if (next.length === 0) delete copy[cue];
  else copy[cue] = next;
  return copy;
};

interface Props {
  videoId: string;
  renderJobId: string;
  cues: readonly SubtitleCue[];
  emphasisOn: boolean;
  onMarks: (marks: EmphasisMarks) => void;
  onShow: (cue: number) => void;
  onMessage: (message: string) => void;
}

/** Cue words with key-word toggles and the AI button (disabled with its reason without AI). */
export function EmphasisEditor({
  videoId,
  renderJobId,
  cues,
  emphasisOn,
  onMarks,
  onShow,
  onMessage,
}: Props) {
  const state = useEmphasis(videoId, renderJobId);
  const actions = useSubtitleActions();
  const [marks, setMarks] = useState<EmphasisMarks>({});
  useEffect(() => {
    if (state.data) setMarks(state.data.marks);
  }, [state.data]);
  useEffect(() => onMarks(marks), [marks, onMarks]);
  const fail = (error: Error) => onMessage(error.message);
  const aiReason = state.data && !state.data.aiAvailable ? state.data.aiReason : null;
  return (
    <section className={styles.panel} aria-labelledby="emphasis-title">
      <div className={styles.toolbar}>
        <h3 id="emphasis-title" className={styles.title}>
          {COPY.title}
        </h3>
        <div className={styles.row}>
          <Button
            size="sm"
            variant="secondary"
            disabled={!state.data?.aiAvailable || actions.emphasis.isPending}
            title={aiReason ?? undefined}
            onClick={() =>
              actions.emphasis.mutate(
                { videoId, renderJobId },
                { onError: fail, onSuccess: next => onMessage(COPY.aiDone(next.cached)) },
              )
            }
          >
            {actions.emphasis.isPending ? COPY.aiBusy : COPY.ai}
          </Button>
          <Button
            size="sm"
            disabled={actions.emphasis.isPending}
            onClick={() =>
              actions.emphasis.mutate(
                { videoId, renderJobId, marks },
                { onError: fail, onSuccess: () => onMessage(COPY.saved) },
              )
            }
          >
            {COPY.save}
          </Button>
        </div>
      </div>
      {aiReason && <p className={styles.hint}>{aiReason}</p>}
      {!emphasisOn && <p className={styles.hint}>{COPY.styleOff}</p>}
      <p className={styles.hint}>{COPY.hint}</p>
      <ol className={styles.list}>
        {cues.map((cue, cueIndex) => (
          <li key={`${cueIndex}-${cue.startMs}`} className={styles.cue}>
            <span className={styles.cueIndex}>{cueIndex + 1}</span>
            {splitWords(cue.text).map((word, wordIndex) => (
              <Chip
                key={wordIndex}
                selected={(marks[cueIndex] ?? []).includes(wordIndex)}
                onClick={() => setMarks(current => toggleMark(current, cueIndex, wordIndex))}
              >
                {word}
              </Chip>
            ))}
            <Button size="sm" variant="link" onClick={() => onShow(cueIndex)}>
              {COPY.show}
            </Button>
          </li>
        ))}
      </ol>
    </section>
  );
}
