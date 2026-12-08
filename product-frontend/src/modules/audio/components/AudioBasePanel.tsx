'use client';

import Link from 'next/link';
import { Banner, Button, SegmentedControl, Select } from '@/common/ui';
import { scriptHref } from '@/modules/script/lib/scriptLabels';
import VoiceCreator from '@/modules/studio/components/sections/VoiceCreator';
import { isAudioNotConnected, useProviderVoices } from '@/modules/studio/hooks/useAudioGeneration';
import { useStudioAssets } from '@/modules/studio/hooks/useStudioLibrary';
import type { AudioEngine, AudioTrackDetail, AudioTrackPatch, VoiceSettings } from '../api/audio-tracks.api';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import { DEFAULT_EDGE_VOICE, ENGINE_OPTIONS } from '../lib/audioLabels';
import styles from '../styles/AudioWorkspace.module.css';
import { formatPercent, formatSpeed, RangeField } from './RangeField';

const CATEGORY_LABELS: Record<string, string> = {
  premade: 'Sistema',
  cloned: 'Clonada',
  generated: 'Diseñada',
  professional: 'Profesional',
};

const COPY = {
  engine: 'Motor de voz',
  voice: 'Voz',
  pickVoice: 'Elige una voz',
  settings: 'Ajustes de la voz',
  speed: 'Velocidad',
  pitch: 'Tono',
  stability: 'Estabilidad',
  stabilityHint: 'Más alta, más pareja; más baja, más expresiva.',
  similarity: 'Parecido a la voz',
  style: 'Estilo',
  connect: 'Conecta tu clave de ElevenLabs para usar sus voces, la música y los efectos.',
  connectAction: 'Conectar ElevenLabs',
  script: 'Guion',
  noScript: 'Esta pista no sale de un guion.',
  openScript: 'Abrir el guion',
  scriptChanged: 'El guion cambió después de crear la pista.',
  sync: 'Traer cambios',
  videos: 'Videos que la usan',
  noVideos: 'Ningún video la usa todavía.',
  marks: 'Marcas en el texto: [pausa 1s] o [pausa 400ms] para pausar, *palabra* para enfatizar.',
};

export interface AudioBasePanelProps {
  track: AudioTrackDetail;
  onPatch: (patch: AudioTrackPatch) => void;
  onSyncScript: () => void;
  syncing: boolean;
  disabled: boolean;
}

function ElevenLabsVoice({ track, onPatch, disabled }: Pick<AudioBasePanelProps, 'track' | 'onPatch' | 'disabled'>) {
  const voices = useProviderVoices();
  const assets = useStudioAssets(true);
  const audioOptions = (assets.data ?? [])
    .filter((asset) => asset.kind === 'AUDIO')
    .map((asset) => ({ id: asset.id, name: asset.name }));
  if (isAudioNotConnected(voices.error)) {
    return (
      <Banner tone="warning" action={<Link href="/app/ai">{COPY.connectAction}</Link>}>
        {COPY.connect}
      </Banner>
    );
  }
  const list = Array.isArray(voices.data) ? voices.data : [];
  return (
    <>
      <Select
        id="audio-voice"
        label={COPY.voice}
        value={track.voiceId ?? ''}
        placeholder={COPY.pickVoice}
        disabled={disabled || voices.isLoading}
        onChange={(event) => onPatch({ voiceId: event.target.value || null })}
        options={list.map((voice) => ({
          value: voice.id,
          label: `${voice.name} · ${CATEGORY_LABELS[voice.category] ?? voice.category}`,
        }))}
      />
      {voices.error && <p className={styles.error}>{voices.error.message}</p>}
      <VoiceCreator audioOptions={audioOptions} onCreated={(voiceId) => onPatch({ voiceId })} />
    </>
  );
}

function VoiceSettingsFields({ track, onPatch, disabled }: Pick<AudioBasePanelProps, 'track' | 'onPatch' | 'disabled'>) {
  const [settings, setSettings] = useDebouncedValue<VoiceSettings>(track.voiceSettings, (voiceSettings) =>
    onPatch({ voiceSettings }),
  );
  const set = (key: keyof VoiceSettings) => (value: number) => setSettings({ ...settings, [key]: value });
  const eleven = track.engine === 'elevenlabs';
  return (
    <fieldset className={styles.group}>
      <legend className={styles.groupLegend}>{COPY.settings}</legend>
      <RangeField
        label={COPY.speed}
        value={settings.speed}
        min={0.7}
        max={1.2}
        step={0.05}
        format={formatSpeed}
        onChange={set('speed')}
        disabled={disabled}
      />
      {!eleven && (
        <RangeField
          label={COPY.pitch}
          value={settings.pitchHz}
          min={-50}
          max={50}
          step={5}
          format={(value) => `${value > 0 ? '+' : ''}${value} Hz`}
          onChange={set('pitchHz')}
          disabled={disabled}
        />
      )}
      {eleven && (
        <>
          <RangeField
            label={COPY.stability}
            hint={COPY.stabilityHint}
            value={settings.stability}
            min={0}
            max={1}
            step={0.05}
            format={formatPercent}
            onChange={set('stability')}
            disabled={disabled}
          />
          <RangeField
            label={COPY.similarity}
            value={settings.similarity}
            min={0}
            max={1}
            step={0.05}
            format={formatPercent}
            onChange={set('similarity')}
            disabled={disabled}
          />
          <RangeField
            label={COPY.style}
            value={settings.style}
            min={0}
            max={1}
            step={0.05}
            format={formatPercent}
            onChange={set('style')}
            disabled={disabled}
          />
        </>
      )}
      <p className={styles.muted}>{COPY.marks}</p>
    </fieldset>
  );
}

/** Left pane: engine, voice and its settings, the source script and the videos that use the track. */
export function AudioBasePanel({ track, onPatch, onSyncScript, syncing, disabled }: AudioBasePanelProps) {
  const voices = useNarrationVoices(track.voiceId);
  const engineHint = ENGINE_OPTIONS.find((option) => option.value === track.engine)?.hint;
  return (
    <div className={styles.sidebar}>
      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.engine}</legend>
        <SegmentedControl<AudioEngine>
          label={COPY.engine}
          hideLabel
          size="sm"
          value={track.engine}
          disabled={disabled}
          onChange={(engine) => onPatch({ engine, voiceId: engine === 'edge' ? DEFAULT_EDGE_VOICE : null })}
          options={ENGINE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        />
        {engineHint && <p className={styles.muted}>{engineHint}</p>}
        {track.engine === 'edge' ? (
          <Select
            id="audio-voice"
            label={COPY.voice}
            value={track.voiceId ?? DEFAULT_EDGE_VOICE}
            disabled={disabled}
            onChange={(event) => onPatch({ voiceId: event.target.value })}
            options={voices.options}
          />
        ) : (
          <ElevenLabsVoice track={track} onPatch={onPatch} disabled={disabled} />
        )}
      </fieldset>

      <VoiceSettingsFields track={track} onPatch={onPatch} disabled={disabled} />

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.script}</legend>
        {track.script ? (
          <>
            <Link href={scriptHref(track.script.id)}>{track.script.title}</Link>
            {track.scriptChanged && (
              <Banner
                tone="warning"
                action={
                  <Button size="sm" variant="secondary" loading={syncing} disabled={disabled} onClick={onSyncScript}>
                    {COPY.sync}
                  </Button>
                }
              >
                {COPY.scriptChanged}
              </Banner>
            )}
          </>
        ) : (
          <p className={styles.hint}>{COPY.noScript}</p>
        )}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.videos}</legend>
        {track.projects.length === 0 ? (
          <p className={styles.hint}>{COPY.noVideos}</p>
        ) : (
          <ul className={styles.plainList}>
            {track.projects.map((project) => (
              <li key={project.id}>
                <Link href={`/app/studio/${encodeURIComponent(project.id)}?etapa=sound`}>{project.title}</Link>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
    </div>
  );
}
