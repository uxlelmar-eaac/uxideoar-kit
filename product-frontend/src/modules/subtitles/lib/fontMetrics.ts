/**
 * Font metrics for the preview: the same advance widths the render reads from
 * the font files, so drawn boxes and pills fit the text in JASSUB as in the MP4.
 * Faces load on demand; until then the generator uses its width estimate.
 */
import { useMemo, useSyncExternalStore } from 'react';
import {
  createTextMeasurer,
  faceKey,
  parseFontMetrics,
  type FontMetrics,
  type ResolvedFace,
  type TextMeasurer,
} from '@/shared/subtitle-style';
import { fetchFontBytes } from '../api/subtitles.api';
import { catalogFontUrl, userFontPath } from './previewAss';

/** Replaced (never mutated) when faces load, so it doubles as the store snapshot. */
let metrics: ReadonlyMap<string, FontMetrics> = new Map();
const loading = new Set<string>();
const listeners = new Set<() => void>();

const store = (key: string, value: FontMetrics) => {
  metrics = new Map(metrics).set(key, value);
};
const notify = () => listeners.forEach(listener => listener());
const EMPTY: ReadonlyMap<string, FontMetrics> = new Map();

const bytesOf = async (face: ResolvedFace): Promise<Uint8Array> => {
  if (face.source === 'user') return fetchFontBytes(userFontPath(face.file));
  const response = await fetch(catalogFontUrl(face.file));
  if (!response.ok) throw new Error(`font ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
};

/** Loads the metrics of these faces once; previews built after that measure for real. */
export async function ensureFaceMetrics(faces: readonly ResolvedFace[]): Promise<void> {
  const missing = faces.filter(face => {
    const key = faceKey(face);
    return !metrics.has(key) && !loading.has(key);
  });
  if (missing.length === 0) return;
  missing.forEach(face => loading.add(faceKey(face)));
  const loaded = await Promise.all(
    missing.map(async face => {
      try {
        const parsed = parseFontMetrics(await bytesOf(face));
        if (parsed) store(faceKey(face), parsed);
        return parsed !== null;
      } catch {
        // The estimate stays for a face that cannot be read.
        return false;
      } finally {
        loading.delete(faceKey(face));
      }
    }),
  );
  if (loaded.some(Boolean)) notify();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Measures with the faces loaded so far; a new measurer when more arrive, so memoised previews rebuild. */
export function usePreviewMeasurer(): TextMeasurer {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => metrics,
    () => EMPTY,
  );
  return useMemo(() => createTextMeasurer(face => snapshot.get(faceKey(face))), [snapshot]);
}
