'use client';

import { useState } from 'react';
import { Select } from '@/common/ui';
import { AvatarOverlayEditor } from '@/modules/avatars/components/AvatarOverlayEditor';
import type { RenderJob } from '@/modules/studio/api/render-jobs.api';
import { formatLabel } from '../lib/videoLabels';
import styles from '../styles/VideoWorkspace.module.css';
import { formatDateTime } from './RenderJobCard';

const COPY = {
  title: 'Avatar sobre el video',
  hint: 'Pon un avatar en stop motion sobre un render terminado. No se vuelve a renderizar: el original se guarda y puedes quitar la capa cuando quieras.',
  pickRender: 'Render',
  noRenders: 'Renderiza el video para ponerle un avatar.',
};

/** Avatar tool of the Video workspace (PLAN-AVATARS AV-4.4): one finished render at a time. */
export function VideoAvatarView({
  renders,
  onDone,
  onError,
}: {
  renders: RenderJob[];
  onDone: (message: string) => void;
  onError: (error: Error) => void;
}) {
  const ready = renders.filter(job => job.status === 'SUCCEEDED');
  const [jobId, setJobId] = useState<string | null>(null);
  const job = ready.find(entry => entry.id === jobId) ?? ready[0] ?? null;

  return (
    <section className={styles.card} aria-labelledby="video-avatar">
      <h2 id="video-avatar" className={styles.sectionTitle}>
        {COPY.title}
      </h2>
      <p className={styles.hint}>{COPY.hint}</p>
      {job ? (
        <>
          {ready.length > 1 && (
            <Select
              id="video-avatar-render"
              label={COPY.pickRender}
              value={job.id}
              onChange={event => setJobId(event.target.value)}
              options={ready.map(entry => ({
                value: entry.id,
                label: `${formatLabel(entry.source.templateId)} · ${formatDateTime(entry.createdAt)}${entry.cutId ? ' · corte' : ''}`,
              }))}
            />
          )}
          <AvatarOverlayEditor key={job.id} job={job} onDone={onDone} onError={onError} />
        </>
      ) : (
        <p className={styles.hint}>{COPY.noRenders}</p>
      )}
    </section>
  );
}
