'use client';

import { useState } from 'react';
import { HiOutlineFilm } from 'react-icons/hi2';
import { Button, Select, Skeleton } from '@/common/ui';
import { isRenderJobClosed, renderArtifactUrl, type RenderJob } from '@/modules/studio/api/render-jobs.api';
import { useCancelRenderJobMutation } from '@/modules/studio/hooks/useRenderJobs';
import type { VideoDetail } from '../api/videos.api';
import type { VideoDraftPatch } from '../hooks/useVideoDraft';
import { formatLabel } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { RenderJobCard, formatDateTime } from './RenderJobCard';
import { VideoAnimationCard } from './VideoAnimationCard';

const NONE = '';

const COPY = {
  render: 'Renderizar',
  renderAll: (count: number) => (count === 1 ? 'Renderizar' : `Renderizar los ${count} formatos`),
  renderOne: (name: string) => `Solo ${name}`,
  rendering: 'Encolando…',
  noFormats: 'Elige al menos un formato en Formatos.',
  queue: 'En curso',
  cancel: 'Cancelar',
  versions: 'Versiones',
  versionsHint: 'Cada render queda guardado; el más nuevo de cada formato es el que se publica.',
  noVersions: 'Aún no hay renders de este video.',
  compare: 'Comparar',
  compareHint: 'Elige dos versiones para verlas lado a lado.',
  left: 'Izquierda',
  right: 'Derecha',
  pick: 'Elige una versión',
  cut: 'Corte',
  loading: 'Cargando renders…',
};

const labelOf = (job: RenderJob) =>
  `${formatLabel(job.source.templateId)} · ${formatDateTime(job.createdAt)}${job.cutId ? ` · ${COPY.cut}` : ''}`;

function ComparePane({ job, label }: { job: RenderJob | undefined; label: string }) {
  return (
    <div className={styles.compareSide}>
      <strong className={styles.muted}>{label}</strong>
      {job ? (
        <video controls preload="metadata" src={renderArtifactUrl(job.id, 'VIDEO')} poster={renderArtifactUrl(job.id, 'THUMBNAIL')} />
      ) : (
        <p className={styles.hint}>{COPY.pick}</p>
      )}
    </div>
  );
}

/** Queue, versions per format and a side-by-side comparison of two versions. */
export function VideoRenderView({
  video,
  renders,
  loading,
  onRender,
  queueing,
  onError,
  onEdit,
  disabled,
}: {
  video: VideoDetail;
  renders: RenderJob[];
  loading: boolean;
  onRender: (formats?: string[]) => void;
  queueing: boolean;
  onError: (error: Error) => void;
  onEdit: (patch: VideoDraftPatch) => void;
  disabled: boolean;
}) {
  const cancel = useCancelRenderJobMutation();
  const [leftId, setLeftId] = useState(NONE);
  const [rightId, setRightId] = useState(NONE);
  const open = renders.filter((job) => !isRenderJobClosed(job.status));
  const closed = renders.filter((job) => isRenderJobClosed(job.status));
  const ready = closed.filter((job) => job.status === 'SUCCEEDED');
  const options = [{ value: NONE, label: COPY.pick }, ...ready.map((job) => ({ value: job.id, label: labelOf(job) }))];

  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-render">
        <h2 id="video-render" className={styles.sectionTitle}>
          {COPY.render}
        </h2>
        {video.formats.length === 0 ? (
          <p className={styles.error}>{COPY.noFormats}</p>
        ) : (
          <div className={styles.row}>
            <Button
              iconStart={<HiOutlineFilm />}
              loading={queueing}
              loadingLabel={COPY.rendering}
              disabled={disabled}
              onClick={() => onRender()}
            >
              {COPY.renderAll(video.formats.length)}
            </Button>
            {video.formats.length > 1 &&
              video.formats.map((format) => (
                <Button key={format} size="sm" variant="secondary" disabled={disabled || queueing} onClick={() => onRender([format])}>
                  {COPY.renderOne(formatLabel(format))}
                </Button>
              ))}
          </div>
        )}
      </section>

      <VideoAnimationCard video={video} onEdit={onEdit} disabled={disabled} />

      {open.length > 0 && (
        <section className={styles.stack} aria-labelledby="video-queue">
          <h2 id="video-queue" className={styles.sectionTitle}>
            {COPY.queue}
          </h2>
          <ul className={styles.renderGrid}>
            {open.map((job) => (
              <RenderJobCard
                key={job.id}
                job={job}
                title={job.cutId ? `${COPY.cut} · ${formatLabel(job.source.templateId)}` : undefined}
                extraActions={
                  <Button
                    size="sm"
                    variant="ghost"
                    loading={cancel.isPending && cancel.variables === job.id}
                    onClick={() => cancel.mutate(job.id, { onError })}
                  >
                    {COPY.cancel}
                  </Button>
                }
              />
            ))}
          </ul>
        </section>
      )}

      <section className={styles.stack} aria-labelledby="video-versions">
        <h2 id="video-versions" className={styles.sectionTitle}>
          {COPY.versions}
        </h2>
        <p className={styles.muted}>{COPY.versionsHint}</p>
        {loading && <p className={styles.hint}>{COPY.loading}</p>}
        {loading && <Skeleton variant="block" height="12rem" />}
        {!loading && closed.length === 0 && <p className={styles.hint}>{COPY.noVersions}</p>}
        <ul className={styles.renderGrid}>
          {closed.map((job) => (
            <RenderJobCard
              key={job.id}
              job={job}
              title={job.cutId ? `${COPY.cut} · ${formatLabel(job.source.templateId)}` : undefined}
            />
          ))}
        </ul>
      </section>

      {ready.length > 1 && (
        <section className={styles.card} aria-labelledby="video-compare">
          <h2 id="video-compare" className={styles.sectionTitle}>
            {COPY.compare}
          </h2>
          <p className={styles.muted}>{COPY.compareHint}</p>
          <div className={styles.compare}>
            <Select id="video-compare-left" label={COPY.left} value={leftId} onChange={(event) => setLeftId(event.target.value)} options={options} />
            <Select id="video-compare-right" label={COPY.right} value={rightId} onChange={(event) => setRightId(event.target.value)} options={options} />
            <ComparePane job={ready.find((job) => job.id === leftId)} label={COPY.left} />
            <ComparePane job={ready.find((job) => job.id === rightId)} label={COPY.right} />
          </div>
        </section>
      )}
    </div>
  );
}
