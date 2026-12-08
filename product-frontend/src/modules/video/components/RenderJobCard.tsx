'use client';

import React from 'react';
import { HiArrowDownTray, HiOutlineFilm } from 'react-icons/hi2';
import { Button, Progress, StatusBadge } from '@/common/ui';
import { isRenderJobClosed, renderArtifactUrl, type RenderJob, type RenderJobStatus } from '@/modules/studio/api/render-jobs.api';
import RenderFailure from '@/modules/studio/components/RenderFailure';
import { renderFailureMessage } from '@/modules/studio/lib/renderFailureMessage';
import { renderStageLabel } from '@/modules/studio/lib/renderStageLabel';
import { formatLabel } from '../lib/videoLabels';
import styles from '../styles/VideoList.module.css';

export const RENDER_STATUS_LABEL: Record<RenderJobStatus, string> = {
  QUEUED: 'En cola',
  RUNNING: 'Renderizando',
  SUCCEEDED: 'Listo',
  FAILED: 'Falló',
  CANCELLED: 'Cancelado',
};

export const RENDER_STAGE_LABEL: Record<string, string> = {
  queued: 'En cola',
  voice: 'Voz',
  frames: 'Escenas',
  finishing: 'Acabado',
  muxing: 'Empaquetando',
  done: 'Hecho',
};

const COPY = {
  open: 'Abrir',
  subtitles: 'Subtítulos',
};

export type FrameShape = 'vertical' | 'horizontal' | 'square';

export const frameShapeOf = (templateId: string): FrameShape =>
  templateId === 'vertical-reel' ? 'vertical' : templateId === 'quote-card' ? 'square' : 'horizontal';

export const formatDateTime = (iso: string): string =>
  new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));

/** One render: thumbnail, format, state, progress and its files. */
export function RenderJobCard({
  job,
  title,
  extraActions,
}: {
  job: RenderJob;
  /** Defaults to the format name. */
  title?: React.ReactNode;
  extraActions?: React.ReactNode;
}) {
  const ready = job.status === 'SUCCEEDED';
  const hasThumbnail = job.artifacts.some((artifact) => artifact.kind === 'THUMBNAIL');
  const open = !isRenderJobClosed(job.status);
  return (
    <li className={styles.card}>
      <span className={styles.thumb} data-format={frameShapeOf(job.source.templateId)}>
        {ready && hasThumbnail ? (
          <img alt="" src={renderArtifactUrl(job.id, 'THUMBNAIL')} loading="lazy" />
        ) : (
          <HiOutlineFilm aria-hidden />
        )}
      </span>
      <div className={styles.cardHead}>
        <strong>{title ?? formatLabel(job.source.templateId)}</strong>
        <StatusBadge status={job.status} label={RENDER_STATUS_LABEL[job.status]} />
      </div>
      <p className={styles.meta}>{formatDateTime(job.createdAt)}</p>
      {open && (
        <Progress
          value={job.progress}
          showLabel
          label={renderStageLabel(job.stage, RENDER_STAGE_LABEL)}
        />
      )}
      {ready && (
        <div className={styles.actions}>
          <Button asChild size="sm" variant="primary" iconStart={<HiArrowDownTray aria-hidden />}>
            <a download href={renderArtifactUrl(job.id, 'VIDEO')}>
              MP4
            </a>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <a href={renderArtifactUrl(job.id, 'VIDEO')} target="_blank" rel="noreferrer">
              {COPY.open}
            </a>
          </Button>
          <Button asChild size="sm" variant="ghost">
            <a download href={renderArtifactUrl(job.id, 'SUBTITLES')}>
              {COPY.subtitles}
            </a>
          </Button>
          {extraActions}
        </div>
      )}
      {!ready && extraActions && <div className={styles.actions}>{extraActions}</div>}
      {job.status === 'FAILED' && (
        <p className={styles.reason} title={job.failureReason ?? undefined}>
          {renderFailureMessage(job.failureReason).message}
        </p>
      )}
      {(job.status === 'FAILED' || job.status === 'CANCELLED') && (
        <RenderFailure failureReason={job.failureReason} jobId={job.id} showReason={false} />
      )}
    </li>
  );
}
