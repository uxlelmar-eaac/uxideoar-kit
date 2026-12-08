'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HiOutlineFilm } from 'react-icons/hi2';
import { Button, Progress, Skeleton, StatusBadge } from '@/common/ui';
import { renderArtifactUrl } from '@/modules/studio/api/render-jobs.api';
import { useImportProjectVideo, useVideoList } from '../hooks/useVideo';
import { VIDEO_STATUS_BADGE, VIDEO_STATUS_LABEL, formatLabel, videoHref, videoSubtitle } from '../lib/videoLabels';
import styles from '../styles/VideoList.module.css';
import { frameShapeOf } from './RenderJobCard';

const COPY = {
  title: 'Video en el taller',
  open: 'Abrir en el taller',
  create: 'Llevar al taller de videos',
  createHint:
    'En el taller eliges formatos y calidad, estilo de subtítulos, portada, marca, cortes y el texto para publicar; sus renders quedan juntos.',
  render: 'Renderizar',
  publish: 'Publicar',
  error: 'No se pudo leer el video de este proyecto.',
};

/** The project's workshop video: its state and latest render, or the way in. */
export function LinkedVideoCard({ projectId }: { projectId: string }) {
  const router = useRouter();
  const list = useVideoList(projectId);
  const importVideo = useImportProjectVideo();
  const video = list.data?.[0];

  if (list.isLoading) return <Skeleton variant="block" height="6rem" />;
  if (list.isError) return <p className={styles.error}>{COPY.error}</p>;

  if (!video) {
    return (
      <section className={styles.card} aria-label={COPY.title}>
        <p className={styles.hint}>{COPY.createHint}</p>
        <div className={styles.actions}>
          <Button
            iconStart={<HiOutlineFilm aria-hidden />}
            loading={importVideo.isPending}
            onClick={() => importVideo.mutate(projectId, { onSuccess: (created) => router.push(videoHref(created.id)) })}
          >
            {COPY.create}
          </Button>
        </div>
        {importVideo.error && <p className={styles.error}>{importVideo.error.message}</p>}
      </section>
    );
  }

  const cover = video.latestReady.find((render) => render.hasThumbnail);
  const progress = video.inProgress[0];
  return (
    <section className={styles.card} aria-label={COPY.title}>
      <span className={styles.thumb} data-format={frameShapeOf(cover?.templateId ?? video.formats[0] ?? '')}>
        {cover ? <img alt="" src={renderArtifactUrl(cover.id, 'THUMBNAIL')} /> : <HiOutlineFilm aria-hidden />}
      </span>
      <div className={styles.cardHead}>
        <strong>{video.title}</strong>
        <StatusBadge status={VIDEO_STATUS_BADGE[video.status]} label={VIDEO_STATUS_LABEL[video.status]} />
      </div>
      <p className={styles.meta}>{videoSubtitle(video)}</p>
      {progress && <Progress value={progress.progress} label={formatLabel(progress.templateId)} showLabel />}
      <div className={styles.actions}>
        <Button asChild>
          <Link href={videoHref(video.id)}>{COPY.open}</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href={videoHref(video.id, 'render')}>{COPY.render}</Link>
        </Button>
        <Button asChild variant="ghost">
          <Link href={videoHref(video.id, 'publish')}>{COPY.publish}</Link>
        </Button>
      </div>
    </section>
  );
}
