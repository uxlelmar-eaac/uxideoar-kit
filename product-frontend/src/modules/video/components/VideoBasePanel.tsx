'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { Banner, Button, Input, Select } from '@/common/ui';
import { useAudioTrackList } from '@/modules/audio/hooks/useAudioTrack';
import { audioTrackHref } from '@/modules/audio/lib/audioLabels';
import { useScriptList } from '@/modules/script/hooks/useScript';
import { scriptHref } from '@/modules/script/lib/scriptLabels';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import { RENDER_LOOKS } from '@/modules/studio/components/LookPicker';
import { NARRATION_VOICES } from '@/modules/studio/components/VoicePicker';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import { VISUAL_STYLES } from '@/modules/studio/lib/visualStyles';
import type { VideoDetail, VideoPatch } from '../api/videos.api';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import styles from '../styles/VideoWorkspace.module.css';

const NONE = '';

const COPY = {
  title: 'Título',
  sources: 'Fuentes',
  project: 'Proyecto',
  noProject: 'Sin proyecto',
  openProject: 'Abrir el proyecto',
  editScenes: 'Editar escenas',
  script: 'Guion',
  noScript: 'Sin guion',
  openScript: 'Abrir el guion',
  track: 'Pista de audio',
  noTrack: 'Sin pista: voz automática',
  openTrack: 'Abrir la pista',
  notMixed: 'La pista aún no está mezclada: el render usará la narración del proyecto o la voz automática.',
  stale: (parts: string[]) => `Cambió ${parts.join(', ')} después del último render.`,
  staleParts: { script: 'el guion', audio: 'la pista', scenes: 'las escenas' },
  rerender: 'Traer cambios',
  look: 'Aspecto',
  treatment: 'Tratamiento',
  visualStyle: 'Estilo visual',
  noStyle: 'Sin estilo',
  voice: 'Voz automática',
  voiceHint: 'Se usa cuando no hay pista ni narración en el proyecto.',
};

export interface VideoBasePanelProps {
  video: VideoDetail;
  onEdit: (patch: VideoDraftPatch) => void;
  onSource: (patch: VideoPatch) => void;
  onRerender: () => void;
  rendering: boolean;
  disabled: boolean;
}

/** Left pane: title, the sources the video is built from, and its look. */
export function VideoBasePanel({ video, onEdit, onSource, onRerender, rendering, disabled }: VideoBasePanelProps) {
  const voices = useNarrationVoices(video.voiceId);
  const projects = useQuery({ queryKey: ['studio-projects', 'all'], queryFn: listStudioProjects, staleTime: 60_000 });
  const scripts = useScriptList();
  const tracks = useAudioTrackList();
  const staleParts = (Object.keys(video.stale) as Array<keyof VideoDetail['stale']>)
    .filter((key) => video.stale[key])
    .map((key) => COPY.staleParts[key]);

  type Named = { id: string; title: string };
  const withCurrent = (rows: Named[] | undefined, current: Named | null): Named[] =>
    current && !rows?.some((row) => row.id === current.id) ? [current, ...(rows ?? [])] : (rows ?? []);

  return (
    <div className={styles.sidebar}>
      <Input
        label={COPY.title}
        value={video.title}
        maxLength={120}
        disabled={disabled}
        onChange={(event) => onEdit({ title: event.target.value })}
      />

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.sources}</legend>
        {staleParts.length > 0 && (
          <Banner
            tone="warning"
            action={
              <Button size="sm" variant="secondary" loading={rendering} disabled={disabled} onClick={onRerender}>
                {COPY.rerender}
              </Button>
            }
          >
            {COPY.stale(staleParts)}
          </Banner>
        )}
        <Select
          id="video-source-project"
          label={COPY.project}
          value={video.project?.id ?? NONE}
          disabled={disabled}
          onChange={(event) => onSource({ projectId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noProject },
            ...withCurrent(projects.data, video.project).map((project) => ({ value: project.id, label: project.title })),
          ]}
        />
        {video.project && (
          <div className={styles.sourceLinks}>
            <Link href={`/app/studio/${encodeURIComponent(video.project.id)}?etapa=idea`}>{COPY.openProject}</Link>
            <Link href={`/app/studio/${encodeURIComponent(video.project.id)}?etapa=scenes`}>{COPY.editScenes}</Link>
          </div>
        )}
        <Select
          id="video-source-script"
          label={COPY.script}
          value={video.script?.id ?? NONE}
          disabled={disabled}
          onChange={(event) => onSource({ scriptId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noScript },
            ...withCurrent(scripts.data, video.script).map((script) => ({ value: script.id, label: script.title })),
          ]}
        />
        {video.script && (
          <div className={styles.sourceLinks}>
            <Link href={scriptHref(video.script.id)}>{COPY.openScript}</Link>
          </div>
        )}
        <Select
          id="video-source-track"
          label={COPY.track}
          value={video.audioTrack?.id ?? NONE}
          disabled={disabled}
          onChange={(event) => onSource({ audioTrackId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noTrack },
            ...withCurrent(tracks.data, video.audioTrack).map((track) => ({ value: track.id, label: track.title })),
          ]}
        />
        {video.audioTrack && (
          <div className={styles.sourceLinks}>
            <Link href={audioTrackHref(video.audioTrack.id)}>{COPY.openTrack}</Link>
          </div>
        )}
        {video.audioTrack && !video.audioTrack.mixed && <p className={styles.muted}>{COPY.notMixed}</p>}
      </fieldset>

      <fieldset className={styles.group}>
        <legend className={styles.groupLegend}>{COPY.look}</legend>
        <Select
          id="video-look"
          label={COPY.treatment}
          value={video.lookId ?? 'plano'}
          disabled={disabled}
          onChange={(event) => onEdit({ lookId: event.target.value === 'plano' ? null : event.target.value })}
          options={RENDER_LOOKS.map((look) => ({ value: look.id, label: look.label }))}
        />
        <Select
          id="video-visual-style"
          label={COPY.visualStyle}
          value={video.visualStyleId ?? NONE}
          disabled={disabled}
          onChange={(event) => onEdit({ visualStyleId: event.target.value || null })}
          options={[
            { value: NONE, label: COPY.noStyle },
            ...VISUAL_STYLES.map((style) => ({ value: style.id, label: style.label })),
          ]}
        />
        <Select
          id="video-voice"
          label={COPY.voice}
          value={video.voiceId ?? NARRATION_VOICES[0].id}
          disabled={disabled}
          onChange={(event) => onEdit({ voiceId: event.target.value })}
          options={voices.options}
        />
        <p className={styles.muted}>{COPY.voiceHint}</p>
      </fieldset>
    </div>
  );
}
