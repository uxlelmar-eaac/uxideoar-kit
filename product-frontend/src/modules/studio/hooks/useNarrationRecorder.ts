'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type NarrationRecorderState =
  | 'idle'
  | 'recording'
  | 'recorded'
  | 'unsupported'
  | 'denied';

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined;
}

function extensionFor(mime: string): string {
  if (mime.includes('mp4')) return 'm4a';
  if (mime.includes('ogg')) return 'ogg';
  return 'webm';
}

/**
 * Browser mic capture for studio narration (Sloth-improved: record in-app).
 * Caller uploads the resulting File via completeVoiceStage.
 */
export function useNarrationRecorder() {
  const [state, setState] = useState<NarrationRecorderState>('idle');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const clearRecording = useCallback(() => {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    setBlobUrl(null);
    setFile(null);
    setError(null);
    if (state !== 'unsupported' && state !== 'denied') {
      setState('idle');
    }
  }, [blobUrl, state]);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof MediaRecorder === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setState('unsupported');
    }
    return () => {
      if (mediaRef.current && mediaRef.current.state !== 'inactive') {
        mediaRef.current.stop();
      }
      stopTracks();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
    // Intentionally once on mount/unmount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(async () => {
    setError(null);
    if (typeof MediaRecorder === 'undefined') {
      setState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stopTracks();
        const type = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type });
        const next = new File(
          [blob],
          `narration.${extensionFor(type)}`,
          { type },
        );
        const url = URL.createObjectURL(blob);
        setBlobUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
        setFile(next);
        setState('recorded');
      };
      mediaRef.current = recorder;
      recorder.start();
      setState('recording');
    } catch {
      setState('denied');
      setError('Mic permission denied.');
      stopTracks();
    }
  }, []);

  const stop = useCallback(() => {
    if (mediaRef.current && mediaRef.current.state !== 'inactive') {
      mediaRef.current.stop();
    }
  }, []);

  return {
    state,
    blobUrl,
    file,
    error,
    start,
    stop,
    clearRecording,
  };
}
