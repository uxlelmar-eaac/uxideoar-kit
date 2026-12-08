'use client';

import Link from 'next/link';
import { Button, Select } from '@/common/ui';
import { useAudioTrackList } from '@/modules/audio/hooks/useAudioTrack';
import { audioTrackHref } from '@/modules/audio/lib/audioLabels';
import { scriptHref } from '@/modules/script/lib/scriptLabels';
import LookPicker, { RENDER_LOOKS, type RenderLookId } from '@/modules/studio/components/LookPicker';
import VisualStylePicker from '@/modules/studio/components/VisualStylePicker';
import { VIDEO_FORMATS } from '@/modules/studio/lib/videoFormats';
import { visualStyleChoiceOf } from '@/modules/studio/lib/visualStyles';
import type { StoryboardDetail, StoryboardPatch } from '../api/storyboards.api';
import styles from '../styles/Storyboard.module.css';

const COPY = {
  format: 'Formato',
  formatHint: 'Las imágenes se generan con la orientación de este formato.',
  style: 'Estilo de las imágenes',
  script: 'Guion',
  noScript: 'Este guion gráfico no sale de un guion.',
  sync: 'Traer cambios del guion',
  syncHint: 'Cada escena toma el texto nuevo y conserva su imagen y sus ajustes.',
  narration: 'Narración',
  narrationHint: 'La vista previa reparte el tiempo de las escenas según esta pista.',
  noTrack: 'Sin narración',
  openTrack: 'Abrir la pista',
  videos: 'Videos que lo usan',
  noVideos: 'Ningún video lo usa todavía.',
};

const lookOf = (value: string | null): RenderLookId =>
  RENDER_LOOKS.find((look) => look.id === value)?.id ?? 'plano';

export interface StoryboardBasePanelProps {
  storyboard: StoryboardDetail;
  onPatch: (patch: StoryboardPatch) => void;
  onSyncScript: () => void;
  syncing: boolean;
  disabled: boolean;
}

/** Left pane: format, look and image style, the source script, the narration track and the videos that use it. */
export function StoryboardBasePanel({ storyboard, onPatch, onSyncScript, syncing, disabled }: StoryboardBasePanelProps) {
  const tracks = useAudioTrackList();
  const lookId = lookOf(storyboard.lookId);
  return (
    <div className={styles.sidebar}>
      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.format}</legend>
        <Select
          id="storyboard-format"
          label={COPY.format}
          hideLabel
          value={storyboard.formatId}
          disabled={disabled}
          onChange={(event) => onPatch({ formatId: event.target.value })}
          options={VIDEO_FORMATS.map((format) => ({ value: format.id, label: `${format.name} · ${format.subtitle}` }))}
        />
        <p className={styles.hint}>{COPY.formatHint}</p>
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.style}</legend>
        <LookPicker lookId={lookId} onChange={(id) => onPatch({ lookId: id === 'plano' ? null : id })} />
        <VisualStylePicker
          disabled={disabled}
          lookId={lookId}
          visualStyleId={visualStyleChoiceOf(storyboard.visualStyleId)}
          onChange={(visualStyleId) => onPatch({ visualStyleId })}
        />
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.script}</legend>
        {storyboard.script ? (
          <>
            <Link href={scriptHref(storyboard.script.id)}>{storyboard.script.title}</Link>
            <Button size="sm" variant="secondary" loading={syncing} disabled={disabled} onClick={onSyncScript}>
              {COPY.sync}
            </Button>
            <p className={styles.hint}>{COPY.syncHint}</p>
          </>
        ) : (
          <p className={styles.hint}>{COPY.noScript}</p>
        )}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.narration}</legend>
        <Select
          id="storyboard-track"
          label={COPY.narration}
          hideLabel
          value={storyboard.audioTrack?.id ?? ''}
          disabled={disabled || tracks.isLoading}
          onChange={(event) => onPatch({ audioTrackId: event.target.value || null })}
          options={[
            { value: '', label: COPY.noTrack },
            ...(tracks.data ?? []).map((track) => ({ value: track.id, label: track.title })),
          ]}
        />
        <p className={styles.hint}>{COPY.narrationHint}</p>
        {storyboard.audioTrack && <Link href={audioTrackHref(storyboard.audioTrack.id)}>{COPY.openTrack}</Link>}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.videos}</legend>
        {storyboard.projects.length === 0 ? (
          <p className={styles.hint}>{COPY.noVideos}</p>
        ) : (
          <ul className={styles.plainList}>
            {storyboard.projects.map((project) => (
              <li key={project.id}>
                <Link href={`/app/studio/${encodeURIComponent(project.id)}?etapa=scenes`}>{project.title}</Link>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
    </div>
  );
}
