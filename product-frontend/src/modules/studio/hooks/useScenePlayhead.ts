'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { activeSceneIndexAt, buildSceneTimeSpans } from '../lib/sceneTiming';

/**
 * Playhead clock for the scene storyboard: play/pause, seek, and active scene.
 * `seconds` is the length of each scene, from `sceneSecondsFor`.
 */
export function useScenePlayhead(seconds: readonly number[]) {
  const key = seconds.join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by value, not identity
  const spans = useMemo(() => buildSceneTimeSpans(seconds), [key]);
  const totalSeconds = spans.at(-1)?.endSeconds ?? 0;
  const [currentSeconds, setCurrentSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const frameRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);

  const clamp = useCallback(
    (seconds: number) => Math.max(0, Math.min(totalSeconds, seconds)),
    [totalSeconds],
  );

  const seek = useCallback(
    (seconds: number) => {
      setCurrentSeconds(clamp(seconds));
    },
    [clamp],
  );

  const seekToScene = useCallback(
    (index: number) => {
      const span = spans.find((item) => item.index === index);
      if (span) setCurrentSeconds(span.startSeconds);
    },
    [spans],
  );

  const play = useCallback(() => {
    if (totalSeconds <= 0) return;
    if (currentSeconds >= totalSeconds) setCurrentSeconds(0);
    setIsPlaying(true);
  }, [currentSeconds, totalSeconds]);

  const pause = useCallback(() => setIsPlaying(false), []);

  const toggle = useCallback(() => {
    if (isPlaying) pause();
    else play();
  }, [isPlaying, pause, play]);

  useEffect(() => {
    if (!isPlaying) {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastTickRef.current = null;
      return;
    }
    const tick = (now: number) => {
      const last = lastTickRef.current ?? now;
      lastTickRef.current = now;
      const delta = (now - last) / 1000;
      setCurrentSeconds((previous) => {
        const next = previous + delta;
        if (next >= totalSeconds) {
          setIsPlaying(false);
          return totalSeconds;
        }
        return next;
      });
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      lastTickRef.current = null;
    };
  }, [isPlaying, totalSeconds]);

  useEffect(() => {
    setCurrentSeconds((previous) => clamp(previous));
  }, [clamp, totalSeconds]);

  const activeIndex = activeSceneIndexAt(spans, currentSeconds);

  return {
    spans,
    totalSeconds,
    currentSeconds,
    activeIndex,
    isPlaying,
    play,
    pause,
    toggle,
    seek,
    seekToScene,
  };
}
