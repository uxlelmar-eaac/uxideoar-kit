'use client';

import { HiOutlineSpeakerWave } from 'react-icons/hi2';
import { Banner, Button, Switch } from '@/common/ui';
import type { AudioMix, AudioTrackDetail } from '../api/audio-tracks.api';
import type { useAudioTrackActions } from '../hooks/useAudioTrack';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import styles from '../styles/AudioWorkspace.module.css';
import { AudioTimeline } from './AudioTimeline';
import { formatPercent, formatSeconds, RangeField } from './RangeField';

const COPY = {
  levels: 'Niveles',
  voice: 'Voz',
  music: 'Música',
  effects: 'Efectos',
  ducking: 'Bajar la música cuando hay voz',
  duckingHint: 'Compresión con cadena lateral: la música se aparta sola en cada frase.',
  fadeIn: 'Entrada gradual',
  fadeOut: 'Salida gradual',
  gap: 'Silencio entre bloques',
  mix: 'Mezclar',
  remix: 'Volver a mezclar',
  mixing: 'Mezclando…',
  preview: 'Vista previa de la mezcla',
  stale: 'Cambiaste algo desde la última mezcla: vuelve a mezclar para oírlo y usarlo en el video.',
  needTakes: 'Cada bloque necesita una toma elegida para mezclar.',
  voiceStem: 'Solo voz',
  bedStem: 'Música y efectos',
};

export interface AudioMixViewProps {
  track: AudioTrackDetail;
  actions: ReturnType<typeof useAudioTrackActions>;
  onError: (error: Error) => void;
  disabled: boolean;
}

/** Levels, ducking, fades and gap; the timeline of every layer and the mixed preview. */
export function AudioMixView({ track, actions, onError, disabled }: AudioMixViewProps) {
  const [mix, setMix] = useDebouncedValue<AudioMix>(track.mix, (next) => actions.update.mutate({ mix: next }, { onError }));
  const set = (patch: Partial<AudioMix>) => setMix({ ...mix, ...patch });
  const allChosen = track.blocks.length > 0 && track.timeline.every((entry) => entry.takeId);
  const busy = disabled || actions.mix.isPending;

  return (
    <div className={styles.stack}>
      <AudioTimeline track={track} />

      <section className={styles.card} aria-label={COPY.preview}>
        <div className={styles.row}>
          <h3 className={styles.sectionTitle}>{COPY.preview}</h3>
          <span className={styles.spacer} />
          <Button
            iconStart={<HiOutlineSpeakerWave />}
            loading={actions.mix.isPending}
            loadingLabel={COPY.mixing}
            disabled={busy || !allChosen || actions.update.isPending}
            onClick={() => actions.mix.mutate(undefined, { onError })}
          >
            {track.previewUrl ? COPY.remix : COPY.mix}
          </Button>
        </div>
        {!allChosen && <p className={styles.hint}>{COPY.needTakes}</p>}
        {track.previewUrl && track.status !== 'READY' && <Banner tone="warning">{COPY.stale}</Banner>}
        {track.previewUrl && <audio className={styles.playerWide} controls preload="none" src={track.previewUrl} />}
        {(track.voiceUrl || track.bedUrl) && (
          <div className={styles.stems}>
            {track.voiceUrl && (
              <label className={styles.stem}>
                <span className={styles.muted}>{COPY.voiceStem}</span>
                <audio className={styles.player} controls preload="none" src={track.voiceUrl} />
              </label>
            )}
            {track.bedUrl && (
              <label className={styles.stem}>
                <span className={styles.muted}>{COPY.bedStem}</span>
                <audio className={styles.player} controls preload="none" src={track.bedUrl} />
              </label>
            )}
          </div>
        )}
      </section>

      <section className={styles.card} aria-label={COPY.levels}>
        <h3 className={styles.sectionTitle}>{COPY.levels}</h3>
        <div className={styles.levels}>
          <RangeField label={COPY.voice} value={mix.voiceGain} min={0} max={2} step={0.05} format={formatPercent} disabled={busy} onChange={(voiceGain) => set({ voiceGain })} />
          <RangeField label={COPY.music} value={mix.musicGain} min={0} max={1} step={0.01} format={formatPercent} disabled={busy} onChange={(musicGain) => set({ musicGain })} />
          <RangeField label={COPY.effects} value={mix.sfxGain} min={0} max={2} step={0.05} format={formatPercent} disabled={busy} onChange={(sfxGain) => set({ sfxGain })} />
          <RangeField label={COPY.fadeIn} value={mix.fadeInMs} min={0} max={10000} step={250} format={formatSeconds} disabled={busy} onChange={(fadeInMs) => set({ fadeInMs })} />
          <RangeField label={COPY.fadeOut} value={mix.fadeOutMs} min={0} max={10000} step={250} format={formatSeconds} disabled={busy} onChange={(fadeOutMs) => set({ fadeOutMs })} />
          <RangeField label={COPY.gap} value={mix.gapMs} min={0} max={3000} step={50} format={formatSeconds} disabled={busy} onChange={(gapMs) => set({ gapMs })} />
        </div>
        <Switch
          label={COPY.ducking}
          description={COPY.duckingHint}
          checked={mix.ducking}
          disabled={busy}
          onChange={(event) => set({ ducking: event.target.checked })}
        />
      </section>
    </div>
  );
}
