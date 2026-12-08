'use client';

import { HiOutlinePlus, HiOutlineSparkles, HiOutlineTrash } from 'react-icons/hi2';
import { Banner, Button, IconButton, Input, Select, Switch, Textarea } from '@/common/ui';
import { BLOCK_KIND_LABEL } from '@/modules/script/lib/scriptLabels';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import type { AudioTrackDetail, MusicPlan, MusicSection } from '../api/audio-tracks.api';
import type { useAudioTrackActions } from '../hooks/useAudioTrack';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import styles from '../styles/AudioWorkspace.module.css';
import { formatSeconds, RangeField } from './RangeField';

const MAX_SECTIONS = 8;
const NEW_SECTION_MS = 15_000;

const COPY = {
  current: 'Música de la pista',
  none: 'Sin música todavía.',
  removeMusic: 'Quitar música',
  library: 'Elegir de tu biblioteca',
  pickLibrary: 'Ninguna',
  plan: 'Plan por secciones',
  propose: 'Proponer desde el guion',
  proposing: 'Proponiendo…',
  compose: 'Componer',
  composing: 'Componiendo…',
  prompt: 'Descripción general',
  promptPlaceholder: 'Ej. lo-fi cálido, piano suave, 85 bpm',
  instrumental: 'Instrumental (sin voz cantada)',
  label: 'Nombre',
  style: 'Estilo de la sección',
  block: 'Empieza en',
  noBlock: 'Sin bloque',
  duration: 'Duración',
  addSection: 'Añadir sección',
  removeSection: 'Quitar sección',
  noSections: 'Sin secciones: se compone una sola pieza tan larga como la narración.',
  edgeNote: 'La música con IA usa ElevenLabs. Con edge-tts elige una música de tu biblioteca o cambia el motor en la base.',
};

const newSection = (index: number, blockId: string | null): MusicSection => ({
  id: `s${Date.now().toString(36)}${index}`,
  blockId,
  label: `Sección ${index + 1}`,
  style: '',
  durationMs: NEW_SECTION_MS,
});

export interface AudioMusicViewProps {
  track: AudioTrackDetail;
  actions: ReturnType<typeof useAudioTrackActions>;
  onError: (error: Error) => void;
  disabled: boolean;
}

/** AI music proposed from the script in sections that follow the blocks, or a pick from the library. */
export function AudioMusicView({ track, actions, onError, disabled }: AudioMusicViewProps) {
  const assets = useStudioAssets(true);
  const audios = (assets.data ?? []).filter((asset) => asset.kind === 'AUDIO');
  const [plan, setPlan] = useDebouncedValue<MusicPlan>(track.musicPlan, (musicPlan) =>
    actions.update.mutate(
      {
        musicPlan: {
          ...musicPlan,
          sections: musicPlan.sections.map((section, index) => ({
            ...section,
            label: section.label.trim() || `Sección ${index + 1}`,
          })),
        },
      },
      { onError },
    ),
  );
  const eleven = track.engine === 'elevenlabs';
  const busy = disabled || actions.proposeMusic.isPending || actions.composeMusic.isPending;

  const setSection = (id: string, patch: Partial<MusicSection>) =>
    setPlan({ ...plan, sections: plan.sections.map((section) => (section.id === id ? { ...section, ...patch } : section)) });
  const blockOptions = [
    { value: '', label: COPY.noBlock },
    ...track.blocks.map((block, index) => ({
      value: block.id,
      label: `${index + 1}. ${BLOCK_KIND_LABEL[block.kind]}`,
    })),
  ];

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-label={COPY.current}>
        <h3 className={styles.sectionTitle}>{COPY.current}</h3>
        {track.musicAsset ? (
          <div className={styles.row}>
            <audio className={styles.player} controls preload="none" src={track.musicAsset.url} />
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => actions.update.mutate({ musicAssetId: null }, { onError })}
            >
              {COPY.removeMusic}
            </Button>
          </div>
        ) : (
          <p className={styles.hint}>{COPY.none}</p>
        )}
        <Select
          id="audio-music-library"
          label={COPY.library}
          value={track.musicAsset ? String(track.musicAsset.id) : ''}
          disabled={busy}
          onChange={(event) =>
            actions.update.mutate({ musicAssetId: event.target.value ? Number(event.target.value) : null }, { onError })
          }
          options={[
            { value: '', label: COPY.pickLibrary },
            ...audios.map((asset) => ({ value: String(asset.id), label: asset.name })),
          ]}
        />
      </section>

      {!eleven && <Banner tone="info">{COPY.edgeNote}</Banner>}

      <section className={styles.card} aria-label={COPY.plan}>
        <div className={styles.row}>
          <h3 className={styles.sectionTitle}>{COPY.plan}</h3>
          <span className={styles.spacer} />
          <Button
            size="sm"
            variant="secondary"
            iconStart={<HiOutlineSparkles />}
            loading={actions.proposeMusic.isPending}
            loadingLabel={COPY.proposing}
            disabled={busy || track.blocks.length === 0}
            onClick={() => actions.proposeMusic.mutate(undefined, { onError })}
          >
            {COPY.propose}
          </Button>
          {eleven && (
            <Button
              size="sm"
              loading={actions.composeMusic.isPending}
              loadingLabel={COPY.composing}
              disabled={busy || !plan.prompt.trim()}
              onClick={() => actions.composeMusic.mutate(undefined, { onError })}
            >
              {COPY.compose}
            </Button>
          )}
        </div>
        <Textarea
          label={COPY.prompt}
          rows={2}
          maxLength={400}
          value={plan.prompt}
          placeholder={COPY.promptPlaceholder}
          disabled={busy}
          onChange={(event) => setPlan({ ...plan, prompt: event.target.value })}
        />
        <Switch
          label={COPY.instrumental}
          checked={plan.instrumental}
          disabled={busy}
          onChange={(event) => setPlan({ ...plan, instrumental: event.target.checked })}
        />
        {plan.sections.length === 0 && <p className={styles.muted}>{COPY.noSections}</p>}
        <ol className={styles.sections}>
          {plan.sections.map((section) => (
            <li key={section.id} className={styles.section}>
              <div className={styles.sectionGrid}>
                <Input
                  label={COPY.label}
                  value={section.label}
                  maxLength={40}
                  disabled={busy}
                  onChange={(event) => setSection(section.id, { label: event.target.value })}
                />
                <Select
                  id={`music-block-${section.id}`}
                  label={COPY.block}
                  value={section.blockId ?? ''}
                  disabled={busy}
                  onChange={(event) => setSection(section.id, { blockId: event.target.value || null })}
                  options={blockOptions}
                />
              </div>
              <Input
                label={COPY.style}
                value={section.style}
                maxLength={200}
                disabled={busy}
                onChange={(event) => setSection(section.id, { style: event.target.value })}
              />
              <div className={styles.row}>
                <div className={styles.grow}>
                  <RangeField
                    label={COPY.duration}
                    value={section.durationMs}
                    min={3000}
                    max={120000}
                    step={1000}
                    format={formatSeconds}
                    disabled={busy}
                    onChange={(durationMs) => setSection(section.id, { durationMs })}
                  />
                </div>
                <IconButton
                  size="sm"
                  aria-label={COPY.removeSection}
                  icon={<HiOutlineTrash />}
                  disabled={busy}
                  onClick={() => setPlan({ ...plan, sections: plan.sections.filter((item) => item.id !== section.id) })}
                />
              </div>
            </li>
          ))}
        </ol>
        <div className={styles.addRow}>
          <Button
            size="sm"
            variant="ghost"
            iconStart={<HiOutlinePlus />}
            disabled={busy || plan.sections.length >= MAX_SECTIONS}
            onClick={() =>
              setPlan({
                ...plan,
                sections: [...plan.sections, newSection(plan.sections.length, track.blocks[plan.sections.length]?.id ?? null)],
              })
            }
          >
            {COPY.addSection}
          </Button>
        </div>
      </section>
    </div>
  );
}
