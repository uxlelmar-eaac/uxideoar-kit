'use client';

import { useEffect, useRef, useState } from 'react';
import { previewVoice, type VoicePreviewInput } from '../api/voice-library.api';

/**
 * Plays test phrases one at a time: keeps the object URL of the last take, frees the previous
 * one, and remembers which control asked for it so only that one shows the player.
 */
export function usePreviewAudio() {
  const [take, setTake] = useState<{ owner: string; url: string } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ owner: string; message: string } | null>(null);
  const urlRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );

  const play = async (owner: string, input: VoicePreviewInput) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPending(owner);
    setError(null);
    try {
      const blob = await previewVoice(input, controller.signal);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setTake({ owner, url });
    } catch (caught) {
      if (controller.signal.aborted) return;
      setError({ owner, message: caught instanceof Error ? caught.message : String(caught) });
    } finally {
      if (abortRef.current === controller) setPending(null);
    }
  };

  return {
    play,
    urlFor: (owner: string) => (take?.owner === owner ? take.url : null),
    isPending: (owner: string) => pending === owner,
    errorFor: (owner: string) => (error?.owner === owner ? error.message : null),
    busy: pending !== null,
  };
}
