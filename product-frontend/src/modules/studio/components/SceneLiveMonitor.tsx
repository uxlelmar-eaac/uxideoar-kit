'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { sceneKindsCopy } from '../i18n/sceneKinds.es';
import { sceneStoryboardCopy as COPY } from '../i18n/sceneStoryboard.es';
import { isSceneKind } from '../lib/sceneKind';
import type { SceneMotion, SceneTextPosition, SceneTransition } from '../lib/studioScene';
import styles from '../styles/SceneLiveMonitor.module.css';

export type SceneLiveMonitorProps = {
  sceneText: string;
  sceneIndex: number;
  /** Changes on every cut, so the picture replays its entrance. */
  sceneKey?: string;
  backgroundUrl?: string;
  /** AI clip made from the scene still; plays instead of the CSS camera move. */
  clipUrl?: string;
  isPlaying: boolean;
  /** Builtin card id — drives CSS preview shell (no Remotion). */
  styleId?: string;
  /** Drawn over the picture (the montage subtitles). */
  overlay?: ReactNode;
  /** `fijo` look keeps `auto` scenes still, as the render does. */
  lookId?: string;
  motion?: SceneMotion;
  transition?: SceneTransition;
  textPosition?: SceneTextPosition;
  /** Scene kind of a rich render: the engine draws it, the monitor names it over the still. */
  kind?: string;
};

const SHELL_CLASS: Record<string, string> = {
  noticiero: styles.shellNoticiero,
  explicativo: styles.shellExplicativo,
  reel: styles.shellReel,
  documental: styles.shellDocumental,
  cita: styles.shellCita,
  // Vertical safe zone, like a reel.
  'animado-3d': styles.shellReel,
};

/** Muted loop that follows the monitor's play state; the render never uses its sound either. */
function SceneClip({ url, playing, poster }: { url: string; playing: boolean; poster?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (playing) void video.play().catch(() => undefined);
    else video.pause();
  }, [playing, url]);
  return <video ref={ref} className={styles.pictureClip} src={url} poster={poster} muted loop playsInline preload="metadata" />;
}

/**
 * Full-bleed frame for the active scene (Remotion-monitor equivalent without Remotion).
 * Shows background + overlaid text so the user sees the cut before FFmpeg; the
 * camera move and the entrance are CSS approximations of the render filters.
 */
export default function SceneLiveMonitor({
  sceneText,
  sceneIndex,
  sceneKey,
  backgroundUrl,
  clipUrl,
  isPlaying,
  styleId,
  lookId,
  motion,
  transition,
  textPosition,
  kind,
  overlay,
}: SceneLiveMonitorProps) {
  const drawnBy = isSceneKind(kind) && kind !== 'still' ? sceneKindsCopy.kinds[kind] : null;
  const shell = (styleId && SHELL_CLASS[styleId]) || styles.shellDefault;
  const resolvedMotion =
    motion === undefined || motion === 'auto' ? (lookId === 'fijo' ? 'fijo' : 'zoomIn') : motion;
  return (
    <div
      aria-label={COPY.liveMonitor}
      className={`${styles.monitor} ${shell}`}
      data-playing={isPlaying ? 'true' : 'false'}
      data-style={styleId ?? 'default'}
      data-text-position={textPosition ?? 'default'}
    >
      <div
        aria-hidden
        className={styles.picture}
        data-transition={transition ?? 'fade'}
        key={sceneKey ?? sceneIndex}
      >
        {clipUrl ? (
          <SceneClip url={clipUrl} playing={isPlaying} poster={backgroundUrl} />
        ) : (
          <div
            className={styles.pictureMotion}
            data-motion={resolvedMotion}
            style={backgroundUrl ? { backgroundImage: `url(${backgroundUrl})` } : undefined}
          />
        )}
      </div>
      <span className={styles.badge}>{COPY.sceneCell(sceneIndex)}</span>
      {drawnBy && (
        <span className={styles.kindBadge} title={sceneKindsCopy.kindDescriptions[kind as keyof typeof sceneKindsCopy.kinds]}>
          {drawnBy}
        </span>
      )}
      {textPosition !== 'hidden' && <p className={styles.caption}>{sceneText.trim() || '—'}</p>}
      {overlay}
    </div>
  );
}
