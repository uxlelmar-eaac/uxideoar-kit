'use client';

import { useState } from 'react';
import { Button, Input } from '@/common/ui';
import { rewriteScene } from '../api/creative.api';
import styles from '../styles/Creative.module.css';

const MAX_PAUSE_MS = 4000;

const COPY = {
  pause: 'Pausa antes de la voz (ms)',
  pauseHint:
    'Con una pausa, la voz se lee escena por escena: cada escena dura lo que dura su voz y, al volver a renderizar, solo se vuelven a leer las escenas que cambiaste.',
  instruction: 'Indicación para la IA (opcional)',
  instructionPlaceholder: 'Más corto, más claro, con un ejemplo…',
  rewrite: 'Reescribir con IA',
  rewriting: 'Reescribiendo…',
  needsProject: 'Guarda el proyecto para reescribir con IA.',
};

const pauseOf = (value: string): number | undefined => {
  if (value === '') return undefined;
  const ms = Math.round(Number(value));
  return Number.isFinite(ms) ? Math.min(MAX_PAUSE_MS, Math.max(0, ms)) : undefined;
};

/** Fine edit of one scene: its voice timing and an AI rewrite of only its text. */
export default function SceneFineTune({
  projectId,
  index,
  voicePauseMs,
  disabled,
  onPause,
  onText,
}: {
  projectId: string | null;
  index: number;
  voicePauseMs: number | undefined;
  disabled: boolean;
  onPause: (ms: number | undefined) => void;
  onText: (text: string) => void;
}) {
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rewrite = async () => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    try {
      const result = await rewriteScene(projectId, index, instruction.trim() || undefined);
      onText(result.text);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.list}>
      <Input
        disabled={disabled}
        hint={COPY.pauseHint}
        inputMode="numeric"
        label={COPY.pause}
        max={MAX_PAUSE_MS}
        min={0}
        step={100}
        type="number"
        value={voicePauseMs ?? ''}
        onChange={(event) => onPause(pauseOf(event.target.value))}
      />
      <Input
        disabled={disabled || busy}
        label={COPY.instruction}
        maxLength={500}
        placeholder={COPY.instructionPlaceholder}
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
      />
      <div className={styles.row}>
        <Button
          size="sm"
          variant="secondary"
          disabled={disabled || !projectId || busy}
          loading={busy}
          loadingLabel={COPY.rewriting}
          onClick={() => void rewrite()}
        >
          {COPY.rewrite}
        </Button>
        {!projectId && <span className={styles.muted}>{COPY.needsProject}</span>}
      </div>
      {error && (
        <p className={styles.muted} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
