'use client';

import { useMemo } from 'react';
import type { SubtitleCue } from '@/shared/subtitle-style';
import { useSubtitleFonts, useVideoSubtitles } from '../hooks/useSubtitles';
import { usePreviewMeasurer } from '../lib/fontMetrics';
import { previewAss, type PreviewFormat } from '../lib/previewAss';
import { SubtitlePreview } from './SubtitlePreview';

export interface MontageCue {
  startMs: number;
  endMs: number;
  words: readonly { text: string; startMs: number; endMs: number }[];
}

const MAIN = 'main';

/** Whether the video burns subtitles (its switch, else its style); null while unknown. */
export function useVideoBurnsSubtitles(videoId: string): boolean | null {
  const view = useVideoSubtitles(videoId);
  if (!view.data) return null;
  return view.data.burn ?? view.data.effectiveStyle.burn;
}

/**
 * The montage monitor's subtitles: the video's own style drawn by JASSUB with
 * the shared generator, on the montage clock. Ranges and key words belong to the
 * render's cues, so the montage shows the main style only.
 */
export function MontageSubtitles({
  videoId,
  lines,
  format,
  clock,
}: {
  videoId: string;
  lines: readonly MontageCue[];
  format: PreviewFormat;
  clock: () => number;
}) {
  const view = useVideoSubtitles(videoId);
  const fonts = useSubtitleFonts();
  const measure = usePreviewMeasurer();
  const style = view.data?.effectiveStyle ?? null;
  const cues = useMemo<SubtitleCue[]>(
    () =>
      lines.map(line => ({
        startMs: line.startMs,
        endMs: line.endMs,
        text: line.words.map(word => word.text).join(' '),
        words: line.words.map(word => ({ ...word })),
      })),
    [lines],
  );
  const preview = useMemo(
    () =>
      style && cues.length > 0
        ? previewAss({
            styles: { [MAIN]: { ...style, burn: true } },
            mainStyleId: MAIN,
            format,
            cues,
            emphasis: {},
            userFonts: fonts.data?.user ?? [],
            measure,
          })
        : null,
    [style, cues, format, fonts.data, measure],
  );
  const burns = view.data ? (view.data.burn ?? view.data.effectiveStyle.burn) : false;
  if (!preview || !burns) return null;
  return (
    <SubtitlePreview
      ass={preview.ass}
      faces={preview.faces}
      format={format}
      loopMs={1000}
      clock={clock}
      overlay
      label="Subtítulos del montaje"
    />
  );
}
