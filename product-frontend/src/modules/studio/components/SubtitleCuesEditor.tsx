'use client';

import { Button, Textarea } from '@/common/ui';
import { useEffect, useState } from 'react';
import { formatSrt, parseSrt, updateCueText } from '../lib/subtitleCues';
import styles from '../styles/StudioPreview.module.css';

const COPY = {
  title: 'Subtítulos',
  load: 'Cargar SRT',
  save: 'Guardar subtítulos',
  download: 'Descargar editado',
  reburn: 'Reaplicar al video',
  empty: 'Sin cues todavía.',
  saving: 'Guardando…',
  reburning: 'Reaplicando…',
} as const;

/**
 * Lightweight cue list editor: load SRT text, edit lines, download or save.
 */
export default function SubtitleCuesEditor({
  initialSrt,
  onSave,
  onReburn,
  busy = false,
}: {
  initialSrt: string;
  onSave?: (srt: string) => Promise<void>;
  onReburn?: () => Promise<void>;
  busy?: boolean;
}) {
  const [cues, setCues] = useState(() => parseSrt(initialSrt));

  useEffect(() => {
    setCues(parseSrt(initialSrt));
  }, [initialSrt]);

  const srt = formatSrt(cues);

  return (
    <div className={styles.subtitleEditor}>
      <p className={styles.deliveryTitle}>{COPY.title}</p>
      {cues.length === 0 ? (
        <p className={styles.hint}>{COPY.empty}</p>
      ) : (
        <ul className={styles.subtitleCueList}>
          {cues.map(cue => (
            <li key={cue.index} className={styles.subtitleCue}>
              <span className={styles.hint}>
                {cue.start} → {cue.end}
              </span>
              <Textarea
                hideLabel
                label={`Cue ${cue.index}`}
                className={styles.composerInput}
                onChange={event => setCues(updateCueText(cues, cue.index, event.target.value))}
                rows={2}
                value={cue.text}
              />
            </li>
          ))}
        </ul>
      )}
      <div className={styles.deliveryActions}>
        <a
          className={styles.download}
          download="subtitles.srt"
          href={`data:application/x-subrip;charset=utf-8,${encodeURIComponent(srt)}`}
        >
          {COPY.download}
        </a>
        {onSave && (
          <Button
            variant="secondary"

            disabled={busy || cues.length === 0}
            onClick={() => void onSave(srt)}
          >
            {busy ? COPY.saving : COPY.save}
          </Button>
        )}
        {onReburn && (
          <Button
            variant="secondary"

            disabled={busy || cues.length === 0}
            onClick={() => void onReburn()}
          >
            {busy ? COPY.reburning : COPY.reburn}
          </Button>
        )}
      </div>
    </div>
  );
}
