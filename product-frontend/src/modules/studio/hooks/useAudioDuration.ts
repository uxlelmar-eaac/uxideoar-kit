'use client';

import { useEffect, useState } from 'react';

/** Length of an audio file in seconds, once its metadata loads; `null` until then. */
export function useAudioDuration(url: string | null | undefined): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    setSeconds(null);
    if (!url || typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'metadata';
    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setSeconds(audio.duration);
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    audio.src = url;
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.src = '';
    };
  }, [url]);
  return seconds;
}
