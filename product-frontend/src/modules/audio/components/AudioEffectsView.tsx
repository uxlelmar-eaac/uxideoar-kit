'use client';

import Link from 'next/link';
import { useState } from 'react';
import { HiOutlinePlus, HiOutlineSparkles, HiOutlineTrash } from 'react-icons/hi2';
import { Badge, Banner, Button, IconButton, Input, Select, Switch } from '@/common/ui';
import { BLOCK_KIND_LABEL } from '@/modules/script/lib/scriptLabels';
import type { AudioCue, AudioCueInput, AudioTrackDetail } from '../api/audio-tracks.api';
import type { useAudioTrackActions } from '../hooks/useAudioTrack';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import styles from '../styles/AudioWorkspace.module.css';
import { formatPercent, formatSeconds, RangeField } from './RangeField';

const MAX_CUES = 24;
const DEFAULT_SFX_MS = 2000;

const COPY = {
  suggest: 'Sugerir desde el guion',
  suggesting: 'Sugiriendo…',
  add: 'Añadir efecto',
  newPrompt: 'Describe el efecto (ej. «whoosh rápido»)',
  prompt: 'Qué suena',
  block: 'Bloque',
  noBlock: 'Desde el inicio',
  offset: 'Desde el inicio del bloque',
  autoLength: 'Duración automática',
  length: 'Duración',
  gain: 'Volumen',
  generate: 'Generar',
  regenerate: 'Regenerar',
  generating: 'Generando…',
  pending: 'Sin generar',
  remove: 'Quitar efecto',
  empty: 'Sin efectos. Pide sugerencias o añade uno.',
  connect: 'Los efectos se generan con ElevenLabs. Conecta tu clave para crearlos; la pista se mezcla sin ellos.',
  connectAction: 'Conectar ElevenLabs',
};

interface CueDraft {
  blockId: string | null;
  prompt: string;
  offsetMs: number;
  durationMs: number | null;
  gain: number;
}

const draftOf = (cue: AudioCue): CueDraft => ({
  blockId: cue.blockId,
  prompt: cue.prompt,
  offsetMs: cue.offsetMs,
  durationMs: cue.durationMs,
  gain: cue.gain,
});

function EffectRow({
  cue,
  blockOptions,
  blockLengthMs,
  onSave,
  onGenerate,
  generating,
  onDelete,
  disabled,
}: {
  cue: AudioCue;
  blockOptions: Array<{ value: string; label: string }>;
  blockLengthMs: (blockId: string | null) => number;
  onSave: (input: AudioCueInput) => void;
  onGenerate: () => void;
  generating: boolean;
  onDelete: () => void;
  disabled: boolean;
}) {
  const [draft, setDraft] = useDebouncedValue<CueDraft>(draftOf(cue), (next) => {
    if (next.prompt.trim().length >= 3) onSave(next);
  });
  const set = (patch: Partial<CueDraft>) => setDraft({ ...draft, ...patch });
  const maxOffset = Math.max(1000, blockLengthMs(draft.blockId));
  return (
    <li className={styles.section}>
      <div className={styles.sectionGrid}>
        <Input
          label={COPY.prompt}
          value={draft.prompt}
          maxLength={300}
          disabled={disabled}
          onChange={(event) => set({ prompt: event.target.value })}
        />
        <Select
          id={`cue-block-${cue.id}`}
          label={COPY.block}
          value={draft.blockId ?? ''}
          disabled={disabled}
          onChange={(event) => set({ blockId: event.target.value || null, offsetMs: 0 })}
          options={blockOptions}
        />
      </div>
      <RangeField
        label={COPY.offset}
        value={Math.min(draft.offsetMs, maxOffset)}
        min={0}
        max={maxOffset}
        step={100}
        format={formatSeconds}
        disabled={disabled}
        onChange={(offsetMs) => set({ offsetMs })}
      />
      <Switch
        label={COPY.autoLength}
        checked={draft.durationMs === null}
        disabled={disabled}
        onChange={(event) => set({ durationMs: event.target.checked ? null : DEFAULT_SFX_MS })}
      />
      {draft.durationMs !== null && (
        <RangeField
          label={COPY.length}
          value={draft.durationMs}
          min={500}
          max={22000}
          step={500}
          format={formatSeconds}
          disabled={disabled}
          onChange={(durationMs) => set({ durationMs })}
        />
      )}
      <RangeField
        label={COPY.gain}
        value={draft.gain}
        min={0}
        max={2}
        step={0.05}
        format={formatPercent}
        disabled={disabled}
        onChange={(gain) => set({ gain })}
      />
      <div className={styles.row}>
        {cue.url ? (
          <audio className={styles.player} controls preload="none" src={cue.url} />
        ) : (
          <Badge tone="warning">{COPY.pending}</Badge>
        )}
        <span className={styles.spacer} />
        <Button
          size="sm"
          variant={cue.url ? 'ghost' : 'secondary'}
          loading={generating}
          loadingLabel={COPY.generating}
          disabled={disabled}
          onClick={onGenerate}
        >
          {cue.url ? COPY.regenerate : COPY.generate}
        </Button>
        <IconButton size="sm" aria-label={COPY.remove} icon={<HiOutlineTrash />} disabled={disabled} onClick={onDelete} />
      </div>
    </li>
  );
}

export interface AudioEffectsViewProps {
  track: AudioTrackDetail;
  actions: ReturnType<typeof useAudioTrackActions>;
  onError: (error: Error) => void;
  disabled: boolean;
}

/** Sound effects placed per block: suggested from the script or added by hand, generated with ElevenLabs. */
export function AudioEffectsView({ track, actions, onError, disabled }: AudioEffectsViewProps) {
  const [prompt, setPrompt] = useState('');
  const busy = disabled || actions.suggestEffects.isPending;
  const blockOptions = [
    { value: '', label: COPY.noBlock },
    ...track.blocks.map((block, index) => ({ value: block.id, label: `${index + 1}. ${BLOCK_KIND_LABEL[block.kind]}` })),
  ];
  const blockLengthMs = (blockId: string | null) =>
    track.timeline.find((entry) => entry.blockId === blockId)?.durationMs ?? 0;

  const add = () =>
    actions.addEffect.mutate(
      { prompt: prompt.trim(), blockId: track.blocks[0]?.id ?? null, offsetMs: 0, gain: 1 },
      { onSuccess: () => setPrompt(''), onError },
    );

  return (
    <div className={styles.stack}>
      {track.engine !== 'elevenlabs' && (
        <Banner tone="info" action={<Link href="/app/ai">{COPY.connectAction}</Link>}>
          {COPY.connect}
        </Banner>
      )}
      <div className={styles.row}>
        <Button
          size="sm"
          variant="secondary"
          iconStart={<HiOutlineSparkles />}
          loading={actions.suggestEffects.isPending}
          loadingLabel={COPY.suggesting}
          disabled={busy || track.blocks.length === 0 || track.cues.length >= MAX_CUES}
          onClick={() => actions.suggestEffects.mutate(undefined, { onError })}
        >
          {COPY.suggest}
        </Button>
      </div>
      <form
        className={styles.addForm}
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <Input
          label={COPY.newPrompt}
          hideLabel
          placeholder={COPY.newPrompt}
          value={prompt}
          maxLength={300}
          disabled={busy}
          onChange={(event) => setPrompt(event.target.value)}
        />
        <Button
          type="submit"
          variant="secondary"
          iconStart={<HiOutlinePlus />}
          loading={actions.addEffect.isPending}
          disabled={busy || prompt.trim().length < 3 || track.cues.length >= MAX_CUES}
        >
          {COPY.add}
        </Button>
      </form>
      {track.cues.length === 0 ? (
        <p className={styles.hint}>{COPY.empty}</p>
      ) : (
        <ol className={styles.sections}>
          {track.cues.map((cue) => (
            <EffectRow
              key={cue.id}
              cue={cue}
              blockOptions={blockOptions}
              blockLengthMs={blockLengthMs}
              onSave={(input) => actions.updateEffect.mutate({ cueId: cue.id, input }, { onError })}
              onGenerate={() => actions.generateEffect.mutate(cue.id, { onError })}
              generating={actions.generateEffect.isPending && actions.generateEffect.variables === cue.id}
              onDelete={() => actions.deleteEffect.mutate(cue.id, { onError })}
              disabled={busy}
            />
          ))}
        </ol>
      )}
    </div>
  );
}
