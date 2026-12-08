'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { HiOutlineMicrophone, HiOutlineSpeakerWave } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Select } from '@/common/ui';
import { useAudioTrackDetail, useAudioTrackList, useCreateAudioTrack, useLinkAudioTrack } from '@/modules/audio/hooks/useAudioTrack';
import { AUDIO_LIST_HREF, audioTrackHref, audioTrackSubtitle } from '@/modules/audio/lib/audioLabels';
import { useStudioProjectsQuery } from '../../hooks/useStudioProjectsQuery';
import styles from '../../styles/StudioProject.module.css';

const NONE = '';

const COPY = {
  group: 'Taller de voz y música',
  open: 'Abrir en el taller',
  change: 'Cambiar pista',
  cancel: 'Cancelar',
  pick: 'Pista del taller',
  pickPlaceholder: 'Elige una pista…',
  use: 'Usar en este video',
  noneTitle: 'Narra el video en el taller',
  noneSubtitle:
    'Voz por bloque con tomas, música por secciones, efectos y una mezcla con subtítulos exactos; el render la usa tal cual.',
  create: 'Crear desde el guion de este video',
  needScript: 'Vincula primero un guion del taller en la etapa Guion para crear la pista desde él.',
  noTracks: 'Aún no tienes pistas en el taller.',
  goToWorkshop: 'Ir al taller',
  notMixed: 'La pista aún no está mezclada: ábrela y mezcla antes de renderizar.',
};

/** Audio workshop track voicing a studio project, if any. */
export function useProjectAudioTrack(projectId: string | null): { audioTrackId: string | null; scriptId: string | null } {
  const projects = useStudioProjectsQuery();
  const project = projectId ? projects.data?.find((item) => item.id === projectId) : undefined;
  return { audioTrackId: project?.audioTrackId ?? null, scriptId: project?.scriptId ?? null };
}

function TrackPicker({ projectId, excludeId, onDone }: { projectId: string; excludeId: string | null; onDone?: () => void }) {
  const list = useAudioTrackList();
  const link = useLinkAudioTrack();
  const [choice, setChoice] = useState(NONE);
  const options = (list.data ?? []).filter((item) => item.id !== excludeId);

  if (list.isSuccess && options.length === 0) {
    return (
      <p className={styles.sourceHint}>
        {COPY.noTracks} <Link href={AUDIO_LIST_HREF}>{COPY.goToWorkshop}</Link>
      </p>
    );
  }
  return (
    <div className={styles.scriptPicker}>
      <Select
        id="project-audio-pick"
        label={COPY.pick}
        value={choice}
        placeholder={COPY.pickPlaceholder}
        onChange={(event) => setChoice(event.target.value)}
        options={options.map((item) => ({ value: item.id, label: `${item.title} · ${audioTrackSubtitle(item)}` }))}
      />
      <div className={styles.scriptPickerActions}>
        {onDone && (
          <Button size="sm" variant="ghost" onClick={onDone}>
            {COPY.cancel}
          </Button>
        )}
        <Button
          size="sm"
          disabled={!choice}
          loading={link.isPending}
          onClick={() => link.mutate({ trackId: choice, projectId }, { onSuccess: () => onDone?.() })}
        >
          {COPY.use}
        </Button>
      </div>
      {link.error && (
        <p role="alert" className={styles.sourceHint}>
          {link.error.message}
        </p>
      )}
    </div>
  );
}

/**
 * Voz y música section of a project: the workshop track that voices it (open,
 * change) or the way to create one from this video's script.
 */
export default function LinkedAudioCard({ projectId }: { projectId: string | null }) {
  const router = useRouter();
  const { audioTrackId, scriptId } = useProjectAudioTrack(projectId);
  const track = useAudioTrackDetail(audioTrackId);
  const create = useCreateAudioTrack();
  const [changing, setChanging] = useState(false);

  if (!projectId) return null;

  if (!audioTrackId) {
    return (
      <BoxedList title={COPY.group}>
        <ActionRow
          prefix={<HiOutlineMicrophone size={20} />}
          title={COPY.noneTitle}
          subtitle={scriptId ? COPY.noneSubtitle : COPY.needScript}
          suffix={
            <Button
              size="sm"
              variant="secondary"
              disabled={!scriptId}
              loading={create.isPending}
              onClick={() =>
                create.mutate({ projectId }, { onSuccess: (created) => router.push(audioTrackHref(created.id)) })
              }
            >
              {COPY.create}
            </Button>
          }
        />
        <li className={styles.scriptPickerRow}>
          <TrackPicker projectId={projectId} excludeId={null} />
          {create.error && (
            <p role="alert" className={styles.sourceHint}>
              {create.error.message}
            </p>
          )}
        </li>
      </BoxedList>
    );
  }

  const data = track.data;
  return (
    <BoxedList title={COPY.group}>
      <ActionRow
        prefix={<HiOutlineSpeakerWave size={20} />}
        title={data?.title ?? '…'}
        subtitle={data ? audioTrackSubtitle(data) : undefined}
        suffix={
          <Button asChild size="sm" variant="secondary">
            <Link href={audioTrackHref(audioTrackId)}>{COPY.open}</Link>
          </Button>
        }
      />
      <li className={styles.scriptPickerRow}>
        {data && !data.voiceUrl && <p className={styles.sourceHint}>{COPY.notMixed}</p>}
        {data?.previewUrl && <audio controls preload="none" src={data.previewUrl} />}
        {changing ? (
          <TrackPicker projectId={projectId} excludeId={audioTrackId} onDone={() => setChanging(false)} />
        ) : (
          <div className={styles.scriptPickerActions}>
            <Button size="sm" variant="ghost" onClick={() => setChanging(true)}>
              {COPY.change}
            </Button>
          </div>
        )}
      </li>
    </BoxedList>
  );
}
