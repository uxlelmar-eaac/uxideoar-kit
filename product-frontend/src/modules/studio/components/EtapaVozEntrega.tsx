'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/common/ui';
import type { StagesProgress } from '../api/styles.api';
import { useNarrationRecorder } from '../hooks/useNarrationRecorder';
import { etapaVozEntregaCopy as COPY } from '../i18n/etapaVozEntrega.es';
import { completeVoiceStage, isNarrationAudioFile } from '../lib/completeVoiceStage';
import styles from '../styles/StudioStages.module.css';

export function isVoiceStageWaiting(progress: StagesProgress | null): boolean {
  if (!progress || progress.finished || progress.current < 0) return false;
  const current = progress.stages[progress.current];
  return current?.readyKey === 'narration.wav' && !current.done;
}

type VoiceDone = (result: {
  messages: { id: string; role: string; content: string; createdAt: string }[];
}) => void | Promise<void>;

/**
 * Sloth-style voice handoff at Sonido: upload / in-browser record / edge-tts,
 * then resume the agent with `Voz: usuario` | `Voz: edge-tts`.
 */
export default function EtapaVozEntrega({
  projectId,
  progress,
  busy: parentBusy,
  onCompleted,
}: {
  projectId: string | null;
  progress: StagesProgress | null;
  busy?: boolean;
  onCompleted: VoiceDone;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recorder = useNarrationRecorder();
  const waiting = Boolean(projectId && isVoiceStageWaiting(progress));

  useEffect(() => {
    if (!recorder.file || recorder.state !== 'recorded') return;
    setFile(recorder.file);
    setPreviewUrl(recorder.blobUrl);
    setError(null);
  }, [recorder.file, recorder.blobUrl, recorder.state]);

  if (!waiting || !projectId) return null;

  const locked = busy || parentBusy === true;

  const pickFile = (next: File | null) => {
    if (previewUrl && previewUrl !== recorder.blobUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    recorder.clearRecording();
    setError(null);
    if (!next) {
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    if (!isNarrationAudioFile(next)) {
      setError(COPY.badType);
      setFile(null);
      setPreviewUrl(null);
      return;
    }
    setFile(next);
    setPreviewUrl(URL.createObjectURL(next));
  };

  const run = async (mode: 'user' | 'edge-tts') => {
    if (mode === 'user' && !file) {
      setError(COPY.pickFile);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await completeVoiceStage({
        projectId,
        mode,
        file: mode === 'user' ? (file ?? undefined) : undefined,
      });
      pickFile(null);
      await onCompleted({ messages: result.messages });
    } catch (err) {
      setError(err instanceof Error ? err.message : COPY.errorGeneric);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={COPY.ariaLabel} className={styles.researchPanel}>
      <p className={styles.stripTitle}>{COPY.title}</p>
      <p className={styles.hint}>{COPY.hint}</p>

      {recorder.state === 'unsupported' && <p className={styles.hint}>{COPY.recordUnsupported}</p>}
      {recorder.state === 'denied' && (
        <p className={styles.alert} role="alert">
          {COPY.recordDenied}
        </p>
      )}

      {previewUrl && file && (
        <div className={styles.voicePreview}>
          <audio controls src={previewUrl}>
            {COPY.preview}
          </audio>
          <Button
            variant="secondary"
            disabled={locked}
            onClick={() => pickFile(null)}
            type="button"
          >
            {COPY.clear}
          </Button>
        </div>
      )}

      <div className={styles.voiceActions}>
        {recorder.state !== 'unsupported' && (
          <Button
            variant="secondary"
            disabled={locked || recorder.state === 'denied'}
            onClick={() =>
              void (recorder.state === 'recording' ? recorder.stop() : recorder.start())
            }
            type="button"
          >
            {recorder.state === 'recording' ? COPY.recordStop : COPY.recordStart}
          </Button>
        )}
        <input
          accept="audio/*,.m4a,.opus,.flac"
          className={styles.srOnly}
          disabled={locked}
          onChange={event => {
            pickFile(event.target.files?.[0] ?? null);
            event.target.value = '';
          }}
          ref={inputRef}
          type="file"
        />
        <Button
          variant="secondary"
          disabled={locked}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          {COPY.upload}
        </Button>
        <Button
          variant="primary"
          disabled={locked || !file}
          onClick={() => void run('user')}
          type="button"
        >
          {locked ? COPY.busy : COPY.confirmUpload}
        </Button>
        <Button
          variant="secondary"
          disabled={locked}
          onClick={() => void run('edge-tts')}
          type="button"
        >
          {COPY.useTts}
        </Button>
      </div>

      {(error || recorder.error) && (
        <p className={styles.alert} role="alert">
          {error ?? recorder.error}
        </p>
      )}
    </section>
  );
}
