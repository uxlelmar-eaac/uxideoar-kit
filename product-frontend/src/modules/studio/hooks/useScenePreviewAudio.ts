'use client';

import { useEffect, useRef } from 'react';

type BoundTrack = {
  url: string;
  volume: number;
  element: HTMLAudioElement;
};

function syncElement(
  audio: HTMLAudioElement,
  currentSeconds: number,
  isPlaying: boolean,
) {
  if (Math.abs(audio.currentTime - currentSeconds) > 0.35) {
    try {
      audio.currentTime = currentSeconds;
    } catch {
      /* seek before metadata is ready */
    }
  }
  if (isPlaying) {
    void audio.play().catch(() => {
      /* autoplay policies / missing file */
    });
  } else {
    audio.pause();
  }
}

/**
 * Keeps narration/music HTMLAudioElement(s) locked to the storyboard playhead.
 * Omit a URL to keep that channel silent.
 */
export function useScenePreviewAudio(
  narrationUrl: string | null | undefined,
  musicUrl: string | null | undefined,
  currentSeconds: number,
  isPlaying: boolean,
) {
  const tracksRef = useRef<BoundTrack[]>([]);

  useEffect(() => {
    const wanted: { url: string; volume: number }[] = [];
    if (narrationUrl) wanted.push({ url: narrationUrl, volume: 1 });
    if (musicUrl) wanted.push({ url: musicUrl, volume: 0.35 });

    const next: BoundTrack[] = wanted.map(({ url, volume }) => {
      const reuse = tracksRef.current.find((track) => track.url === url);
      if (reuse) {
        reuse.element.volume = volume;
        reuse.volume = volume;
        return reuse;
      }
      const element = new Audio(url);
      element.preload = 'auto';
      element.volume = volume;
      return { url, volume, element };
    });

    for (const previous of tracksRef.current) {
      if (next.some((track) => track.url === previous.url)) continue;
      previous.element.pause();
      previous.element.src = '';
    }
    tracksRef.current = next;

    return () => {
      for (const track of tracksRef.current) {
        track.element.pause();
        track.element.src = '';
      }
      tracksRef.current = [];
    };
  }, [narrationUrl, musicUrl]);

  useEffect(() => {
    for (const track of tracksRef.current) {
      syncElement(track.element, currentSeconds, isPlaying);
    }
  }, [currentSeconds, isPlaying, narrationUrl, musicUrl]);
}
