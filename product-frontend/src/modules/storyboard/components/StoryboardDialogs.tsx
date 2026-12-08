'use client';

import { useRouter } from 'next/navigation';
import { HiCheck, HiOutlineFilm } from 'react-icons/hi2';
import { ActionRow, BoxedList, Button, Modal, Skeleton, Spinner, StatusPage } from '@/common/ui';
import { useStudioProjectsQuery } from '@/modules/studio/hooks/useStudioProjectsQuery';
import { videoHref } from '@/modules/video/lib/videoLabels';
import type { StoryboardDetail } from '../api/storyboards.api';
import { useStoryboardActions } from '../hooks/useStoryboard';

const COPY = {
  useTitle: 'Usar en un video',
  useDescription:
    'El video toma estas escenas (texto, imagen, duración y movimiento) y las vuelve a tomar cada vez que guardas un cambio aquí. «Crear un video» hace uno nuevo con estas escenas, su guion y su pista.',
  projects: 'Tus videos',
  linked: 'Ya usa este guion gráfico',
  emptyTitle: 'Todavía no tienes videos',
  newVideo: 'Crear un video',
  close: 'Listo',
  deleteTitle: '¿Borrar este guion gráfico?',
  deleteDescription:
    'Se borran sus versiones. Los videos que lo usan conservan sus escenas actuales y las imágenes siguen en tu biblioteca.',
  cancel: 'Cancelar',
  confirm: 'Borrar',
};

/** Picks the studio projects whose scenes follow this storyboard, or makes a new video from it. */
export function UseStoryboardInVideoDialog({
  storyboard,
  open,
  onClose,
  onLinked,
  onError,
  beforeCreate,
}: {
  storyboard: StoryboardDetail;
  open: boolean;
  onClose: () => void;
  onLinked: (projectTitle: string) => void;
  onError: (error: Error) => void;
  beforeCreate: () => Promise<unknown>;
}) {
  const router = useRouter();
  const projects = useStudioProjectsQuery();
  const { link, createVideo } = useStoryboardActions(storyboard.id);
  const linkedIds = new Set(storyboard.projects.map((project) => project.id));

  const startVideo = async () => {
    await beforeCreate();
    createVideo.mutate(undefined, { onSuccess: (video) => router.push(videoHref(video.id)), onError });
  };

  return (
    <Modal
      open={open}
      title={COPY.useTitle}
      description={COPY.useDescription}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" loading={createVideo.isPending} onClick={() => void startVideo()}>
            {COPY.newVideo}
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

/** Confirmation before deleting a storyboard from the workshop. */
export function DeleteStoryboardDialog({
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
