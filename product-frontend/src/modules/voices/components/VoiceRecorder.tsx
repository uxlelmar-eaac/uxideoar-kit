'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/common/ui';
import type { Asset } from '@/modules/assets/api/assets.api';
import { uploadVoiceRecording } from '../api/voice-recording.api';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import {
  formatClock,
  READING_PHRASE,
  RECORDER_MAX_SECONDS,
  RECORDER_MIN_SECONDS,
} from '../lib/recorderSupport';
import styles from '../styles/VoiceRecorder.module.css';

const COPY = {
  title: 'Grabar con el micrófono',
  read: 'Lee en voz alta, con tu tono de siempre:',
  guide: `Habla de ${RECORDER_MIN_SECONDS} a ${RECORDER_MAX_SECONDS} segundos en un lugar silencioso, a un palmo del micrófono. Se detiene sola a los ${RECORDER_MAX_SECONDS} s.`,
  permission: 'Permite el acceso al micrófono cuando el navegador lo pida.',
  record: 'Grabar',
  stop: 'Detener',
  again: 'Volver a grabar',
  use: 'Usar esta grabación',
  saving: 'Guardando…',
  cancel: 'Cancelar',
  short: `La grabación es muy corta: necesitas al menos ${RECORDER_MIN_SECONDS} segundos. Vuelve a grabar leyendo la frase completa.`,
  listen: 'Escúchala antes de usarla. Si se oye ruido o eco, vuelve a grabar.',
  level: 'Nivel del micrófono',
  insecureTitle: 'El micrófono necesita una conexión segura',
  insecure: (origin: string) =>
    `Los navegadores solo dejan usar el micrófono en páginas https:// o en localhost, y estás entrando por ${origin}. Para grabar desde el teléfono u otro equipo, abre Uxideoar por HTTPS en tu red local (Raíz → Preparación → «Micrófono desde otros dispositivos»). Mientras tanto, graba una nota de voz con el teléfono y súbela con «Subir audio».`,
  unsupported:
    'Este navegador no puede grabar audio. Usa una versión reciente de Chrome, Firefox, Edge o Safari, o sube un audio grabado.',
};

export interface VoiceRecorderProps {
  /** The recording, already an MP3 of the audio library. */
  onRecorded: (asset: Asset) => void;
  onCancel?: () => void;
}

/** Reads a phrase into the microphone, lets the user listen and keeps the take in the library. */
export function VoiceRecorder({ onRecorded, onCancel }: VoiceRecorderProps) {
  const recorder = useVoiceRecorder();
  const queryClient = useQueryClient();
  const save = useMutation<Asset, Error, Blob>({
    mutationFn: uploadVoiceRecording,
    onSuccess: async asset => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assets'] }),
        queryClient.invalidateQueries({ queryKey: ['studio-library'] }),
      ]);
      recorder.reset();
      onRecorded(asset);
    },
  });

  if (recorder.availability !== 'ok') {
    const insecure = recorder.availability === 'insecure';
    return (
      <div className={styles.panel} role="note" data-testid="voice-recorder-unavailable">
        <p className={styles.title}>{insecure ? COPY.insecureTitle : COPY.title}</p>
        <p className={styles.hint}>
          {insecure ? COPY.insecure(window.location.origin) : COPY.unsupported}
        </p>
        {onCancel && (
          <div className={styles.actions}>
            <Button variant="secondary" size="sm" onClick={onCancel}>
              {COPY.cancel}
            </Button>
          </div>
        )}
      </div>
    );
  }

  const { status, seconds, level, recording } = recorder;
  const tooShort = recording !== null && recording.seconds < RECORDER_MIN_SECONDS;
  const error = recorder.error ?? save.error?.message ?? null;
  return (
    <div className={styles.panel} data-testid="voice-recorder">
      <p className={styles.title}>{COPY.title}</p>
      <div className={styles.phrase}>
        <span className={styles.hint}>{COPY.read}</span>
        <q>{READING_PHRASE}</q>
      </div>
      <p className={styles.hint}>{status === 'requesting' ? COPY.permission : COPY.guide}</p>

      <div className={styles.live}>
        {status === 'recording' ? (
          <Button variant="danger" onClick={recorder.stop}>
            {COPY.stop}
          </Button>
        ) : status !== 'recorded' ? (
          <Button
            onClick={() => void recorder.start()}
            loading={status === 'requesting'}
            loadingLabel={COPY.record}
          >
            {COPY.record}
          </Button>
        ) : null}
        <span className={styles.clock} aria-live="off" data-testid="voice-recorder-clock">
          {status === 'recording' && <span className={styles.dot} aria-hidden="true" />}
          {formatClock(seconds)} / {formatClock(RECORDER_MAX_SECONDS)}
        </span>
        {status === 'recording' && (
          <div
            className={styles.meter}
            role="meter"
            aria-label={COPY.level}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(level * 100)}
          >
            <span className={styles.meterFill} style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
        )}
      </div>

      {recording && (
        <>
          <audio
            className={styles.player}
            controls
            src={recording.url}
            data-testid="voice-recorder-playback"
          />
          <p className={tooShort ? styles.error : styles.hint}>
            {tooShort ? COPY.short : COPY.listen}
          </p>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              onClick={() => void recorder.start()}
              disabled={save.isPending}
            >
              {COPY.again}
            </Button>
            <Button
              onClick={() => save.mutate(recording.blob)}
              disabled={tooShort}
              loading={save.isPending}
              loadingLabel={COPY.saving}
            >
              {COPY.use}
            </Button>
          </div>
        </>
      )}
      {onCancel && status !== 'recording' && !save.isPending && (
        <div className={styles.actions}>
          <Button variant="ghost" size="sm" onClick={onCancel}>
            {COPY.cancel}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
