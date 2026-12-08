'use client';

import { HiOutlineSparkles } from 'react-icons/hi2';
import { Button } from '@/common/ui';
import { RunActivity, type RunActivityCopy } from '@/modules/research/components/RunActivity';
import type { AudioTrackDetail, TrackBlock } from '../api/audio-tracks.api';
import type { useAudioTrackActions } from '../hooks/useAudioTrack';
import { formatMs } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';
import { AudioBlockRow } from './AudioBlockRow';

const ACTIVITY_COPY: Partial<RunActivityCopy> = {
  live: 'Lo que está haciendo el taller',
  starting: 'Preparando la narración…',
  last: (count: number) => `Registro de la última generación (${count} pasos)`,
};

const COPY = {
  narrated: (done: number, total: number) => `${done} de ${total} bloques con toma elegida`,
  length: (ms: number) => `Duración: ${formatMs(ms)}`,
  generateAll: 'Generar todo',
  generating: 'Generando…',
  generateHint: 'Graba los bloques sin toma vigente, mezcla y deja la pista lista. Guarda una versión antes.',
  empty: 'Esta pista no tiene bloques. Trae los del guion desde la base.',
};

export interface AudioVoiceViewProps {
  track: AudioTrackDetail;
  blocks: TrackBlock[];
  onText: (blockId: string, text: string) => void;
  /** Saves pending text before a take reads it. */
  flush: () => Promise<void>;
  actions: ReturnType<typeof useAudioTrackActions>;
  onError: (error: Error) => void;
  generating: boolean;
}

/** Narration per script block: edit the text with marks, record takes and choose one; or generate everything. */
export function AudioVoiceView({ track, blocks, onText, flush, actions, onError, generating }: AudioVoiceViewProps) {
  const chosenCount = blocks.filter((block) =>
    track.takes.some((take) => take.blockId === block.id && take.chosen),
  ).length;
  const lengthMs = track.timeline.reduce((end, entry) => Math.max(end, entry.startMs + entry.durationMs), 0);
  const stale = new Set(track.staleBlockIds);
  const busy = generating || actions.generateTake.isPending;

  const record = async (blockId: string) => {
    await flush();
    actions.generateTake.mutate(blockId, { onError });
  };

  const generateAll = async () => {
    await flush();
    actions.generateAll.mutate(undefined, { onError });
  };

  return (
    <div className={styles.stack}>
      <div className={styles.summary}>
        <span>{COPY.narrated(chosenCount, blocks.length)}</span>
        {lengthMs > 0 && <span>{COPY.length(lengthMs)}</span>}
        <span className={styles.spacer} />
        <Button
          iconStart={<HiOutlineSparkles />}
          loading={generating}
          loadingLabel={COPY.generating}
          disabled={blocks.length === 0 || actions.generateTake.isPending}
          title={COPY.generateHint}
          onClick={() => void generateAll()}
        >
          {COPY.generateAll}
        </Button>
      </div>
      <RunActivity steps={track.progress ?? []} running={generating} copy={ACTIVITY_COPY} flush />
      {blocks.length === 0 ? (
        <p className={styles.hint}>{COPY.empty}</p>
      ) : (
        <ol className={styles.blocks}>
          {blocks.map((block) => (
            <AudioBlockRow
              key={block.id}
              block={block}
              takes={track.takes.filter((take) => take.blockId === block.id)}
              stale={stale.has(block.id)}
              onText={(text) => onText(block.id, text)}
              onRecord={() => void record(block.id)}
              recording={actions.generateTake.isPending && actions.generateTake.variables === block.id}
              onChoose={(takeId) => actions.chooseTake.mutate(takeId, { onError })}
              onDelete={(takeId) => actions.deleteTake.mutate(takeId, { onError })}
              disabled={busy}
            />
          ))}
        </ol>
      )}
    </div>
  );
}
