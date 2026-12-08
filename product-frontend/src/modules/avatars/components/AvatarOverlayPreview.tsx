'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { OverlayPlacement } from '../api/avatarOverlay.api';
import { jitterOffset, placementStyle, previewStageWidth, STOP_MOTION_FPS } from '../lib/stopMotion';
import styles from '../styles/AvatarOverlay.module.css';

export interface AvatarOverlayPreviewProps {
  videoUrl: string;
  frames: readonly string[];
  shotUrls: ReadonlyMap<string, string>;
  placement: OverlayPlacement;
  scale: number;
  jitter: boolean;
  /** Seek requests from the timeline. */
  seekTo: number | null;
  onTime: (seconds: number) => void;
}

const COPY = {
  label: 'Vista previa del avatar sobre el video',
};

const pct = (value: number | undefined): string | undefined =>
  value === undefined ? undefined : `${value * 100}%`;

/**
 * Quick preview in the browser (AV-3.4): the base video plays with its audio
 * and the shot of each tick is swapped on top, before FFmpeg composes anything.
 */
export function AvatarOverlayPreview(props: AvatarOverlayPreviewProps) {
  const video = useRef<HTMLVideoElement>(null);
  const [tick, setTick] = useState(0);
  const [size, setSize] = useState({ width: 16, height: 9 });
  const { onTime } = props;

  useEffect(() => {
    let frame = 0;
    let last = -1;
    const loop = () => {
      const element = video.current;
      const now = element ? Math.floor(element.currentTime * STOP_MOTION_FPS + 1e-4) : -1;
      if (element && now !== last) {
        last = now;
        setTick(now);
        onTime(element.currentTime);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [onTime]);

  useEffect(() => {
    if (props.seekTo !== null && video.current) video.current.currentTime = props.seekTo;
  }, [props.seekTo]);

  // Every shot the plan uses is decoded up front, so swaps never flash.
  useEffect(() => {
    for (const slot of new Set(props.frames)) {
      const url = props.shotUrls.get(slot);
      if (url) new window.Image().src = url;
    }
  }, [props.frames, props.shotUrls]);

  const slot = props.frames[Math.min(tick, props.frames.length - 1)] ?? 'frontal';
  const src = props.shotUrls.get(slot) ?? props.shotUrls.get('frontal');
  const box = useMemo(
    () => placementStyle(props.placement, props.scale, size.width, size.height),
    [props.placement, props.scale, size],
  );
  const wobble = props.jitter ? jitterOffset(tick) : { dx: 0, dy: 0 };
  const style: CSSProperties = {
    height: pct(box.height),
    left: box.center ? '50%' : pct(box.left),
    right: pct(box.right),
    top: pct(box.top),
    bottom: pct(box.bottom),
    transform: `translate(${box.center ? '-50%' : '0'}, 0) translate(${wobble.dx}px, ${wobble.dy}px)`,
  };

  return (
    <figure className={styles.preview} aria-label={COPY.label}>
      <div
        className={styles.stage}
        style={{
          aspectRatio: `${size.width} / ${size.height}`,
          width: previewStageWidth(size.width, size.height),
        }}
      >
        <video
          ref={video}
          className={styles.video}
          src={props.videoUrl}
          controls
          playsInline
          preload="auto"
          onLoadedMetadata={event =>
            setSize({
              width: event.currentTarget.videoWidth || 16,
              height: event.currentTarget.videoHeight || 9,
            })
          }
        />
        {src && <img className={styles.avatar} src={src} alt="" style={style} />}
      </div>
    </figure>
  );
}
