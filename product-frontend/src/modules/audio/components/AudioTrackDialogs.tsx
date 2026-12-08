'use client';

import Link from 'next/link';
import { HiCheck, HiOutlineFilm } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Modal, Skeleton, Spinner, StatusPage } from '@/common/ui';
import { useStudioProjectsQuery } from '@/modules/studio/hooks/useStudioProjectsQuery';
import type { AudioTrackDetail } from '../api/audio-tracks.api';
import { useAudioTrackActions } from '../hooks/useAudioTrack';

const NEW_VIDEO_HREF = '/app/studio/nuevo';

const COPY = {
  useTitle: 'Usar en un video',
  useDescription:
    'El video toma la voz, la música, los efectos y los subtítulos de esta pista al renderizar. Mezcla la pista antes para que quede lista.',
  projects: 'Tus videos',
  linked: 'Ya usa esta pista',
  emptyTitle: 'Todavía no tienes videos',
  newVideo: 'Crear un video',
  close: 'Listo',
  deleteTitle: '¿Borrar esta pista?',
  deleteDescription: 'Se borran sus tomas, efectos, mezclas y versiones. Los videos que la usan vuelven a su voz propia.',
  cancel: 'Cancelar',
  confirm: 'Borrar',
};

/** Picks the studio projects voiced by this track. */
export function UseAudioInVideoDialog({
  track,
  open,
  onClose,
  onLinked,
  onError,
}: {
  track: AudioTrackDetail;
  open: boolean;
  onClose: () => void;
  onLinked: (projectTitle: string) => void;
  onError: (error: Error) => void;
}) {
  const projects = useStudioProjectsQuery();
  const { link } = useAudioTrackActions(track.id);
  const linkedIds = new Set(track.projects.map((project) => project.id));

  return (
    <Modal
      open={open}
      title={COPY.useTitle}
      description={COPY.useDescription}
      onClose={onClose}
      footer={
        <>
          <Button asChild variant="ghost">
            <Link href={NEW_VIDEO_HREF}>{COPY.newVideo}</Link>
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {COPY.close}
          </Button>
        </>
      }
    >
      {projects.isLoading && <Skeleton variant="block" height="8rem" />}
      {projects.isSuccess && projects.data.length === 0 && (
        <StatusPage compact icon={<HiOutlineFilm />} title={COPY.emptyTitle} />
      )}
      {projects.data && projects.data.length > 0 && (
        <BoxedList title={COPY.projects}>
          {projects.data.map((project) => {
            const linked = linkedIds.has(project.id);
            const linking = link.isPending && link.variables === project.id;
            return (
              <ActionRow
                key={project.id}
                title={project.title}
                subtitle={linked ? COPY.linked : undefined}
                prefix={<HiOutlineFilm size={20} />}
                onActivate={() => link.mutate(project.id, { onSuccess: () => onLinked(project.title), onError })}
                suffix={linking ? <Spinner size="sm" /> : linked ? <HiCheck aria-hidden="true" /> : undefined}
              />
            );
          })}
        </BoxedList>
      )}
    </Modal>
  );
}

/** Confirmation before deleting a track from the workshop. */
export function DeleteAudioTrackDialog({
  open,
  deleting,
  onClose,
  onConfirm,
}: {
  open: boolean;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      size="sm"
      title={COPY.deleteTitle}
      description={COPY.deleteDescription}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {COPY.cancel}
          </Button>
          <Button variant="danger" loading={deleting} onClick={onConfirm}>
            {COPY.confirm}
          </Button>
        </>
      }
    >
      {null}
    </Modal>
  );
}
