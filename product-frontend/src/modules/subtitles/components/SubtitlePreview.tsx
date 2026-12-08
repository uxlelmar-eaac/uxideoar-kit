'use client';

import { useEffect, useRef, useState } from 'react';
import type { ResolvedFace } from '@/shared/subtitle-style';
import { fetchFontBytes } from '../api/subtitles.api';
import { ensureFaceMetrics } from '../lib/fontMetrics';
import {
  fallbackFontUrl,
  fontSourcesOf,
  PREVIEW_CANVAS,
  type PreviewFormat,
  userFontPath,
} from '../lib/previewAss';
import styles from '../styles/Subtitles.module.css';

type JassubInstance = import('jassub').default;

export interface SubtitlePreviewProps {
  ass: string;
  faces: readonly ResolvedFace[];
  format: PreviewFormat;
  loopMs: number;
  /** False draws one still frame at `stillMs` (gallery cards out of view, reduced motion). */
  playing?: boolean;
  stillMs?: number;
  /** Media time where the loop starts (a window of a real video's cues). */
  fromMs?: number;
  /** Image behind the subtitles; a neutral scene when absent. */
  background?: string | null;
  label?: string;
  className?: string;
  /** Media time in ms to draw, read every frame (follows a player instead of looping). */
  clock?: () => number;
  /** Transparent layer over another picture (no background of its own). */
  overlay?: boolean;
}

const FRAME_MS = 1000 / 30;
/** Worker and wasm copied by `scripts/vendor-jassub.mjs` (served as plain files). */
const JASSUB_DIR = '/jassub';
const UNAVAILABLE = 'La vista previa necesita WebAssembly y workers; este navegador no los ofrece.';

/**
 * Draws the .ass with JASSUB (libass in WebAssembly), the same engine the
 * render burns with. The worker and the wasm are served from `/jassub`.
 */
export function SubtitlePreview({
  ass,
  faces,
  format,
  loopMs,
  playing = true,
  stillMs = 1500,
  fromMs = 0,
  background,
  label = 'Vista previa de los subtítulos',
  className,
  clock,
  overlay = false,
}: SubtitlePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const instanceRef = useRef<JassubInstance | null>(null);
  const loadedFonts = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bumped once a track is loaded: a paused clock draws it then, not only on new times.
  const [trackVersion, setTrackVersion] = useState(0);
  const canvasSize = PREVIEW_CANVAS[format];
  const assRef = useRef(ass);
  assRef.current = ass;
  const clockRef = useRef(clock);
  clockRef.current = clock;
  const following = clock !== undefined;

  useEffect(() => {
    let disposed = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    (async () => {
      try {
        const { default: JASSUB } = await import('jassub');
        if (disposed) return;
        const origin = window.location.origin;
        const fallback = new URL(fallbackFontUrl(), origin).href;
        const asset = (file: string) => new URL(`${JASSUB_DIR}/${file}`, origin).href;
        const instance = new JASSUB({
          canvas,
          workerUrl: asset('worker.js'),
          wasmUrl: asset('jassub-worker.wasm'),
          wasmWorkerUrl: asset('jassub-worker.js'),
          modernWasmUrl: asset('jassub-worker-modern.wasm'),
          modernWasmWorkerUrl: asset('jassub-worker-modern.js'),
          subContent: assRef.current,
          fonts: [fallback],
          availableFonts: { 'dejavu sans': fallback },
          defaultFont: 'dejavu sans',
          queryFonts: false,
        });
        instanceRef.current = instance;
        await instance.ready;
        loadedFonts.current = new Set([fallback]);
        if (!disposed) setReady(true);
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => {
      disposed = true;
      setReady(false);
      const instance = instanceRef.current;
      instanceRef.current = null;
      if (instance) void instance.destroy().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    void ensureFaceMetrics(faces);
  }, [faces]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!ready || !instance) return;
    let cancelled = false;
    (async () => {
      const sources = fontSourcesOf(faces, window.location.origin);
      const fresh: Array<string | Uint8Array> = sources.catalog.filter(
        url => !loadedFonts.current.has(url),
      );
      for (const id of sources.user) {
        if (loadedFonts.current.has(id)) continue;
        try {
          fresh.push(await fetchFontBytes(userFontPath(id)));
        } catch {
          // A missing user font falls back to DejaVu Sans, as in the render.
        }
        loadedFonts.current.add(id);
      }
      sources.catalog.forEach(url => loadedFonts.current.add(url));
      if (fresh.length > 0) await instance.renderer.addFonts(fresh);
      if (cancelled) return;
      await instance.renderer.setTrack(ass);
      if (!cancelled) setTrackVersion(version => version + 1);
    })().catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [ready, ass, faces]);

  useEffect(() => {
    const instance = instanceRef.current;
    if (!ready || !instance) return;
    const { width, height } = canvasSize;
    const draw = (ms: number) =>
      instance.manualRender(
        { expectedDisplayTime: performance.now(), width, height, mediaTime: ms / 1000 },
        true,
      );
    if (!playing && !following) {
      void draw(fromMs + stillMs).catch(() => undefined);
      return;
    }
    let frame = 0;
    let last = 0;
    let lastTime = Number.NaN;
    let drawing = false;
    const start = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (drawing || now - last < FRAME_MS) return;
      const time = clockRef.current ? clockRef.current() : fromMs + ((now - start) % loopMs);
      // A paused player keeps its frame (one draw per new time).
      if (time === lastTime) return;
      last = now;
      lastTime = time;
      drawing = true;
      draw(time)
        .catch(() => undefined)
        .finally(() => {
          drawing = false;
        });
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, playing, following, loopMs, stillMs, fromMs, canvasSize, ass, trackVersion]);

  return (
    <div
      className={[overlay ? styles.previewOverlay : styles.preview, className]
        .filter(Boolean)
        .join(' ')}
      style={{
        aspectRatio: `${canvasSize.width} / ${canvasSize.height}`,
        ['--ar' as string]: canvasSize.width / canvasSize.height,
      }}
      data-format={format}
      data-ready={ready}
      role="img"
      aria-label={label}
    >
      {overlay ? null : background ? (
        <img className={styles.previewBackground} src={background} alt="" />
      ) : (
        <span className={styles.previewScene} aria-hidden />
      )}
      <canvas
        ref={canvasRef}
        className={styles.previewCanvas}
        width={canvasSize.width}
        height={canvasSize.height}
      />
      {failed && <p className={styles.previewError}>{UNAVAILABLE}</p>}
    </div>
  );
}

/** Same frame without the worker (cards out of view). */
SubtitlePreview.Placeholder = function Placeholder({ format }: { format: PreviewFormat }) {
  const { width, height } = PREVIEW_CANVAS[format];
  return (
    <div className={styles.preview} style={{ aspectRatio: `${width} / ${height}` }} aria-hidden>
      <span className={styles.previewScene} />
    </div>
  );
};
