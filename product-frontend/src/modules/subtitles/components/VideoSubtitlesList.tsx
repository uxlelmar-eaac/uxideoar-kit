'use client';

import { useState } from 'react';
import { Banner, Button, Skeleton } from '@/common/ui';
import { formatDateTime } from '@/modules/video/components/RenderJobCard';
import { isMigrationPending, MIGRATION_PENDING, useSubtitleVideos } from '../hooks/useSubtitles';
import styles from '../styles/Subtitles.module.css';
import { VideoSubtitlesPanel } from './VideoSubtitlesPanel';

const COPY = {
  empty: 'Aún no tienes videos renderizados.',
  pick: 'Elige un video para editar sus subtítulos.',
  reapplying: 'Reaplicando…',
  list: 'Videos con render',
};

/** Tab «Subtítulos de tus videos»: the videos with a render and the panel of the chosen one. */
export function VideoSubtitlesList() {
  const videos = useSubtitleVideos();
  const [selected, setSelected] = useState<string | null>(null);
  if (isMigrationPending(videos.error)) return <Banner tone="warning">{MIGRATION_PENDING}</Banner>;
  if (videos.isLoading) return <Skeleton variant="block" height="10rem" />;
  if (videos.isError) return <Banner tone="error">{videos.error.message}</Banner>;
  if ((videos.data ?? []).length === 0) return <p className={styles.hint}>{COPY.empty}</p>;
  return (
    <div className={styles.split}>
      <ul className={styles.list} aria-label={COPY.list}>
        {(videos.data ?? []).map(video => (
          <li key={video.id}>
            <Button
              variant={selected === video.id ? 'secondary' : 'ghost'}
              className={styles.videoRow}
              aria-pressed={selected === video.id}
              onClick={() => setSelected(video.id)}
            >
              <strong>{video.title}</strong>
              <span className={styles.hint}>
                {video.reapplying ? COPY.reapplying : formatDateTime(video.updatedAt)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
      <div>
        {selected ? (
          <VideoSubtitlesPanel key={selected} videoId={selected} />
        ) : (
          <p className={styles.hint}>{COPY.pick}</p>
        )}
      </div>
    </div>
  );
}
