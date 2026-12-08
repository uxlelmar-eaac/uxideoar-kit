'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import React from 'react';
import { Select, type SelectOption } from '@/common/ui';
import { useAudioTrackList } from '@/modules/audio/hooks/useAudioTrack';
import { useAvatarList } from '@/modules/avatars/hooks/useAvatars';
import { usePresenters } from '@/modules/creative/hooks/useCreative';
import { useScriptList } from '@/modules/script/hooks/useScript';
import { useStoryboardList } from '@/modules/storyboard/hooks/useStoryboard';
import { listStudioProjects } from '@/modules/studio/api/studio-projects.api';
import { RENDER_LOOKS } from '@/modules/studio/components/LookPicker';
import { useSubtitleStyles } from '@/modules/subtitles/hooks/useSubtitles';
import { useNarrationVoices } from '@/modules/voices/hooks/useNarrationVoices';
import { useBrandKits } from '../hooks/useVideo';
import { NOTHING_PICKED, type VideoStartSelection } from '../lib/videoStartSelection';
import styles from '../styles/VideoList.module.css';

const COPY = {
  script: 'Guion',
  pickScript: 'Elige un guion',
  scriptFromProject: 'El del proyecto de escenas',
  research: 'Investigación',
  noResearch: 'Este guion no viene de una investigación.',
  openResearch: 'Investigar un tema',
  noScripts: 'Aún no tienes guiones.',
  openScripts: 'Escribir un guion',
  track: 'Voz y música',
  noTrack: 'Sin pista: narra con voz automática',
  openSound: 'Crear voz y música',
  voice: 'Voz automática',
  defaultVoice: 'La voz por defecto',
  scenes: 'Escenas',
  noScenes: 'Sin escenas: se arman al renderizar',
  fromProject: (title: string) => `De un proyecto: ${title}`,
  openScenes: 'Ver escenas',
  brandKit: 'Kit de marca',
  noBrandKit: 'Sin kit de marca',
  openBrandKit: 'Crear un kit',
  avatar: 'Avatar',
  noAvatar: 'Sin avatar',
  openAvatars: 'Ver avatares',
  presenter: 'Presentador',
  noPresenter: 'Sin presentador',
  openPresenters: 'Ver presentadores',
  subtitleStyle: 'Estilo de subtítulos',
  noSubtitleStyle: 'El estilo por defecto',
  openSubtitles: 'Ver estilos',
  look: 'Look de la imagen',
  defaultLook: 'Plano (por defecto)',
  optional: 'opcional',
};

interface StepProps {
  step: number;
  isOptional: boolean;
  createHref: string;
  createLabel: string;
  children: React.ReactNode;
}

/** One numbered input of the video: the picker plus a link to the tool that makes it. */
function VideoStartStep({ step, isOptional, createHref, createLabel, children }: StepProps) {
  return (
    <div>
      {children}
      <p className={styles.hint}>
        {`Paso ${step}${isOptional ? ` · ${COPY.optional}` : ''} · `}
        <Link href={createHref}>{createLabel}</Link>
      </p>
    </div>
  );
}

const STORYBOARD_PREFIX = 'storyboard:';
const PROJECT_PREFIX = 'project:';

/** One select for both scene sources: the Escenas section (storyboards) and older projects. */
const scenesValueOf = (selection: VideoStartSelection): string =>
  selection.storyboardId !== NOTHING_PICKED
    ? `${STORYBOARD_PREFIX}${selection.storyboardId}`
    : selection.scenesProjectId !== NOTHING_PICKED
      ? `${PROJECT_PREFIX}${selection.scenesProjectId}`
      : NOTHING_PICKED;

const withBlank = (blankLabel: string, options: readonly SelectOption[]): SelectOption[] => [
  { value: NOTHING_PICKED, label: blankLabel },
  ...options,
];

export interface VideoStartPickersProps {
  selection: VideoStartSelection;
  onChange: (patch: Partial<VideoStartSelection>) => void;
}

/** Picks what the new video takes from each studio tool, in production order. */
export function VideoStartPickers({ selection, onChange }: VideoStartPickersProps) {
  const scripts = useScriptList();
  const tracks = useAudioTrackList();
  const voices = useNarrationVoices();
  const brandKits = useBrandKits();
  const subtitleStyles = useSubtitleStyles();
  const avatars = useAvatarList();
  const presenters = usePresenters();
  const readyAvatars = (avatars.data ?? []).filter(avatar => avatar.status === 'ready');
  const storyboards = useStoryboardList();
  const projects = useQuery({
    queryKey: ['studio-projects', 'all'],
    queryFn: listStudioProjects,
    staleTime: 60_000,
  });

  const pickedScript = (scripts.data ?? []).find(script => script.id === selection.scriptId);
  const scriptTracks = (tracks.data ?? []).filter(
    track => selection.scriptId === NOTHING_PICKED || track.script?.id === selection.scriptId,
  );
  const scriptBlankLabel =
    selection.scenesProjectId === NOTHING_PICKED ? COPY.pickScript : COPY.scriptFromProject;

  /** Storyboards bring their script and track when none is picked yet; the user can still change them. */
  const pickScenes = (value: string) => {
    if (value.startsWith(STORYBOARD_PREFIX)) {
      const storyboardId = value.slice(STORYBOARD_PREFIX.length);
      const storyboard = (storyboards.data ?? []).find(entry => entry.id === storyboardId);
      const takesScript = selection.scriptId === NOTHING_PICKED && storyboard?.script;
      onChange({
        storyboardId,
        scenesProjectId: NOTHING_PICKED,
        ...(takesScript
          ? {
              scriptId: storyboard.script!.id,
              audioTrackId: storyboard.audioTrack?.id ?? NOTHING_PICKED,
            }
          : {}),
      });
      return;
    }
    onChange({
      storyboardId: NOTHING_PICKED,
      scenesProjectId: value.startsWith(PROJECT_PREFIX)
        ? value.slice(PROJECT_PREFIX.length)
        : NOTHING_PICKED,
    });
  };

  return (
    <>
      <VideoStartStep
        step={1}
        isOptional={false}
        createHref="/app/studio/guion"
        createLabel={COPY.openScripts}
      >
        <Select
          id="video-script"
          label={COPY.script}
          value={selection.scriptId}
          onChange={event =>
            onChange({ scriptId: event.target.value, audioTrackId: NOTHING_PICKED })
          }
          options={withBlank(
            scriptBlankLabel,
            (scripts.data ?? []).map(script => ({ value: script.id, label: script.title })),
          )}
        />
      </VideoStartStep>
      {scripts.isSuccess && scripts.data.length === 0 && (
        <p className={styles.hint}>{COPY.noScripts}</p>
      )}
      {pickedScript && (
        <p className={styles.hint}>
          {`${COPY.research}: `}
          {pickedScript.research ? (
            pickedScript.research.title
          ) : (
            <>
              {COPY.noResearch} <Link href="/app/studio/investigacion">{COPY.openResearch}</Link>
            </>
          )}
        </p>
      )}

      <div className={styles.sourceRow}>
        <VideoStartStep
          step={2}
          isOptional
          createHref="/app/studio/voz-y-musica"
          createLabel={COPY.openSound}
        >
          <Select
            id="video-track"
            label={COPY.track}
            value={selection.audioTrackId}
            onChange={event => onChange({ audioTrackId: event.target.value })}
            options={withBlank(
              COPY.noTrack,
              scriptTracks.map(track => ({ value: track.id, label: track.title })),
            )}
          />
        </VideoStartStep>
        {selection.audioTrackId === NOTHING_PICKED && (
          <Select
            id="video-voice"
            label={COPY.voice}
            value={selection.voiceId}
            onChange={event => onChange({ voiceId: event.target.value })}
            options={withBlank(COPY.defaultVoice, voices.options)}
          />
        )}
      </div>

      <div className={styles.sourceRow}>
        <VideoStartStep
          step={3}
          isOptional
          createHref="/app/studio/escenas"
          createLabel={COPY.openScenes}
        >
          <Select
            id="video-scenes"
            label={COPY.scenes}
            value={scenesValueOf(selection)}
            onChange={event => pickScenes(event.target.value)}
            options={withBlank(COPY.noScenes, [
              ...(storyboards.data ?? []).map(storyboard => ({
                value: `${STORYBOARD_PREFIX}${storyboard.id}`,
                label: storyboard.title,
              })),
              ...(projects.data ?? []).map(project => ({
                value: `${PROJECT_PREFIX}${project.id}`,
                label: COPY.fromProject(project.title),
              })),
            ])}
          />
        </VideoStartStep>
        <VideoStartStep step={4} isOptional createHref="/app/marca" createLabel={COPY.openBrandKit}>
          <Select
            id="video-brand-kit"
            label={COPY.brandKit}
            value={selection.brandKitId}
            onChange={event => onChange({ brandKitId: event.target.value })}
            options={withBlank(
              COPY.noBrandKit,
              (brandKits.data ?? []).map(kit => ({ value: kit.id, label: kit.name })),
            )}
          />
        </VideoStartStep>
      </div>

      <div className={styles.sourceRow}>
        <VideoStartStep
          step={5}
          isOptional
          createHref="/app/avatares"
          createLabel={COPY.openAvatars}
        >
          <Select
            id="video-avatar"
            label={COPY.avatar}
            value={selection.avatarId}
            onChange={event => onChange({ avatarId: event.target.value })}
            options={withBlank(
              COPY.noAvatar,
              readyAvatars.map(avatar => ({ value: avatar.id, label: avatar.name })),
            )}
          />
        </VideoStartStep>
        <VideoStartStep
          step={6}
          isOptional
          createHref="/app/presentadores"
          createLabel={COPY.openPresenters}
        >
          <Select
            id="video-presenter"
            label={COPY.presenter}
            value={selection.presenterId}
            onChange={event => onChange({ presenterId: event.target.value })}
            options={withBlank(
              COPY.noPresenter,
              (presenters.data ?? []).map(presenter => ({
                value: presenter.id,
                label: presenter.name,
              })),
            )}
          />
        </VideoStartStep>
      </div>

      <div className={styles.sourceRow}>
        <VideoStartStep
          step={7}
          isOptional
          createHref="/app/subtitulos"
          createLabel={COPY.openSubtitles}
        >
          <Select
            id="video-subtitle-style"
            label={COPY.subtitleStyle}
            value={selection.subtitleStyleId}
            onChange={event => onChange({ subtitleStyleId: event.target.value })}
            options={withBlank(
              COPY.noSubtitleStyle,
              (subtitleStyles.data ?? []).map(style => ({ value: style.id, label: style.name })),
            )}
          />
        </VideoStartStep>
        <Select
          id="video-look"
          label={COPY.look}
          value={selection.lookId}
          onChange={event => onChange({ lookId: event.target.value })}
          options={withBlank(
            COPY.defaultLook,
            RENDER_LOOKS.filter(look => look.id !== 'plano').map(look => ({
              value: look.id,
              label: look.label,
            })),
          )}
        />
      </div>
    </>
  );
}
