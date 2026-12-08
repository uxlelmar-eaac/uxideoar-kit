'use client';

import { VideoSubtitlesPanel } from '@/modules/subtitles/components/VideoSubtitlesPanel';
import type { VideoDetail } from '../api/videos.api';
import styles from '../styles/VideoWorkspace.module.css';

const COPY = {
  title: 'Subtítulos',
  hint: 'El estilo viene de la galería de Estilos de subtítulos. Los subtítulos se queman al final, encima del avatar y del logo.',
  gallery: 'Abrir la galería de estilos',
};

/** Tab «Subtítulos» of a video: style, ranges, key words, cue text, burn switch and «Reaplicar». */
export function VideoCaptionsView({ video }: { video: VideoDetail }) {
  return (
    <div className={styles.stack}>
      <section className={styles.card} aria-labelledby="video-caption-style">
        <h2 id="video-caption-style" className={styles.sectionTitle}>
          {COPY.title}
        </h2>
        <p className={styles.hint}>
          {COPY.hint} <a href="/app/subtitulos">{COPY.gallery}</a>
        </p>
        <VideoSubtitlesPanel videoId={video.id} showBurn />
      </section>
    </div>
  );
}
