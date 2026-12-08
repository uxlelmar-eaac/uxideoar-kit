'use client';

import { Badge, Button, Skeleton } from '@/common/ui';
import type { SceneClipEngineId, VideoDetail } from '../api/videos.api';
import { usePrefetchSceneClips, useVideoSceneClips } from '../hooks/useVideo';
import styles from '../styles/VideoWorkspace.module.css';

const ENGINE_LABEL: Record<Exclude<SceneClipEngineId, 'local'>, string> = {
  motion: 'Gráficos, pizarra y caricatura',
  manim: 'Diagramas y fórmulas',
  'gpu-video': 'Video con IA (GPU propia)',
  'gpu-avatar': 'Presentador que habla (GPU)',
  'ai-clip': 'Video con IA (tu llave)',
};

const COPY = {
  engines: 'Motores de animación',
  up: 'Disponible',
  down: 'No disponible',
  kinds: (drawn: number, total: number) =>
    drawn === 0
      ? 'Ninguna escena tiene un tipo de animación: el estilo elige uno al dividir el guion, o asígnalo en Escenas › Animación.'
      : `${drawn} de ${total} escenas se dibujan con un motor; el resto se mueve como imagen.`,
  fallback: 'Si un motor no responde, la escena pasa al siguiente y al final se mueve en local: el render nunca falla por la animación.',
  prefetch: 'Preparar animaciones',
  prefetching: 'Preparando animaciones…',
  prefetchHint: 'Dibuja los clips ahora, con la voz, para que el render solo los monte.',
  prefetchFailed: 'No se pudo empezar a preparar las animaciones.',
  loading: 'Revisando motores…',
};

/** What a rich render will use: engines up, scenes with a kind, and the prefetch button. */
export function VideoRichAnimationDetails({ video, disabled }: { video: VideoDetail; disabled: boolean }) {
  const sceneClips = useVideoSceneClips(video.id);
  const prefetch = usePrefetchSceneClips(video.id);
  if (sceneClips.isLoading) {
    return (
      <>
        <p className={styles.hint}>{COPY.loading}</p>
        <Skeleton variant="block" height="2.5rem" />
      </>
    );
  }
  const data = sceneClips.data;
  if (!data) return null;
  const engines = data.engines ?? {};
  const drawn = data.clips.filter((clip) => clip.kind !== null && clip.kind !== 'still').length;
  const running = Boolean(data.prefetching) || prefetch.isPending;
  return (
    <>
      <p className={styles.muted}>{COPY.kinds(drawn, data.clips.length)}</p>
      <ul className={styles.engineList} aria-label={COPY.engines}>
        {(Object.keys(ENGINE_LABEL) as (keyof typeof ENGINE_LABEL)[]).map((id) => (
          <li key={id}>
            <span>{ENGINE_LABEL[id]}</span>
            <Badge tone={engines[id] ? 'success' : 'neutral'}>{engines[id] ? COPY.up : COPY.down}</Badge>
          </li>
        ))}
      </ul>
      <p className={styles.muted}>{COPY.fallback}</p>
      <Button
        disabled={disabled || running || drawn === 0}
        onClick={() => prefetch.mutate()}
        size="sm"
        variant="secondary"
      >
        {running ? COPY.prefetching : COPY.prefetch}
      </Button>
      <p className={styles.hint}>{prefetch.isError ? COPY.prefetchFailed : COPY.prefetchHint}</p>
    </>
  );
}
