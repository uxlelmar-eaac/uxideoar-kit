'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  levelFromSamples,
  micErrorMessage,
  pickRecorderMime,
  readMicAvailability,
  RECORDER_MAX_SECONDS,
  type MicAvailability,
} from '../lib/recorderSupport';

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'recorded';

export interface VoiceRecording {
  blob: Blob;
  url: string;
  seconds: number;
}

type AudioContextClass = typeof AudioContext;

/** Releases the microphone, the level meter and the timers of one take. */
interface Session {
  stream: MediaStream;
  recorder: MediaRecorder;
  context: AudioContext | null;
  frame: number;
  timer: number;
}

/**
 * One microphone take with MediaRecorder: asks for permission, shows a live level and clock,
 * stops itself at RECORDER_MAX_SECONDS and leaves a blob to listen to before using it.
 */
export function useVoiceRecorder() {
  const [availability, setAvailability] = useState<MicAvailability>('ok');
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const [recording, setRecording] = useState<VoiceRecording | null>(null);
  const [error, setError] = useState<string | null>(null);
  const session = useRef<Session | null>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => setAvailability(readMicAvailability()), []);

  const release = useCallback(() => {
    const current = session.current;
    if (!current) return;
    session.current = null;
    cancelAnimationFrame(current.frame);
    window.clearInterval(current.timer);
    current.stream.getTracks().forEach(track => track.stop());
    void current.context?.close().catch(() => undefined);
    setLevel(0);
  }, []);

  const dropRecording = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setRecording(null);
  }, []);

  useEffect(
    () => () => {
      const current = session.current;
      if (current && current.recorder.state !== 'inactive') {
        current.recorder.onstop = null;
        current.recorder.stop();
      }
      release();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [release],
  );

  const stop = useCallback(() => {
    const recorder = session.current?.recorder;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  }, []);

  const start = useCallback(async () => {
    const now = readMicAvailability();
    setAvailability(now);
    if (now !== 'ok' || session.current) return;
    setError(null);
    dropRecording();
    setSeconds(0);
    setStatus('requesting');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch (cause) {
      setError(micErrorMessage(cause));
      setStatus('idle');
      return;
    }

    const mimeType = pickRecorderMime(MediaRecorder.isTypeSupported?.bind(MediaRecorder));
    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch (cause) {
        stream.getTracks().forEach(track => track.stop());
        setError(micErrorMessage(cause));
        setStatus('idle');
        return;
      }
    }

    const chunks: Blob[] = [];
    const startedAt = performance.now();
    const elapsed = () => (performance.now() - startedAt) / 1000;
    recorder.ondataavailable = event => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      setError(micErrorMessage(null));
    };
    recorder.onstop = () => {
      const took = Math.min(elapsed(), RECORDER_MAX_SECONDS);
      release();
      const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' });
      if (blob.size === 0) {
        setError('El navegador no entregó audio. Vuelve a grabar.');
        setStatus('idle');
        return;
      }
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      setSeconds(took);
      setRecording({ blob, url, seconds: took });
      setStatus('recorded');
    };

    // Level meter: optional, a browser without Web Audio still records.
    let context: AudioContext | null = null;
    let frame = 0;
    const Context =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext;
    if (Context) {
      try {
        context = new Context();
        void context.resume().catch(() => undefined);
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(samples);
          setLevel(levelFromSamples(samples));
          frame = requestAnimationFrame(tick);
          if (session.current) session.current.frame = frame;
        };
        frame = requestAnimationFrame(tick);
      } catch {
        context = null;
      }
    }

    const timer = window.setInterval(() => {
      const took = elapsed();
      setSeconds(Math.min(took, RECORDER_MAX_SECONDS));
      if (took >= RECORDER_MAX_SECONDS) stop();
    }, 200);

    session.current = { stream, recorder, context, frame, timer };
    // Small slices: Safari only hands over data in chunks.
    recorder.start(250);
    setStatus('recording');
  }, [dropRecording, release, stop]);

  const reset = useCallback(() => {
    dropRecording();
    setSeconds(0);
    setError(null);
    setStatus('idle');
  }, [dropRecording]);

  return { availability, status, seconds, level, recording, error, start, stop, reset };
}
