/**
 * SRT helpers the render still needs. Burning subtitles lives in the final
 * pass (subtitle-final-pass.ts) with the shared ASS generator.
 */
import { formatSrtTime, parseSrtTimeMs } from '../../../shared/subtitle-style';
import type { ClipRange } from '../domain/render-finish';

/** Escapes a path for an ffmpeg filter option. The graph splits on colon and comma. */
export const escapeFilterPath = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");

/** ffmpeg rejects an empty SubRip file; one blank millisecond keeps it valid. */
const EMPTY_SRT = '1\n00:00:00,000 --> 00:00:00,001\n \n\n';

/**
 * Keeps the cues inside `range` (relative to its start) and moves them by
 * `offsetMs` (an intro in front). Cues are renumbered.
 */
export const shiftSrt = (
  srt: string,
  range: ClipRange | null,
  offsetMs: number,
): string => {
  const cues = srt
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map(block => block.split('\n'))
    .filter(lines => lines.some(line => line.includes('-->')));
  const kept: string[] = [];
  for (const lines of cues) {
    const timeIndex = lines.findIndex(line => line.includes('-->'));
    const [rawStart, rawEnd] = lines[timeIndex].split('-->');
    let start = parseSrtTimeMs(rawStart.trim());
    let end = parseSrtTimeMs(rawEnd.trim());
    if (range) {
      if (end <= range.startMs || start >= range.endMs) continue;
      start = Math.max(start, range.startMs) - range.startMs;
      end = Math.min(end, range.endMs) - range.startMs;
    }
    const text = lines
      .slice(timeIndex + 1)
      .join('\n')
      .replace(/\n+$/, '');
    kept.push(
      `${kept.length + 1}\n${formatSrtTime(start + offsetMs)} --> ${formatSrtTime(end + offsetMs)}\n${text}\n`,
    );
  }
  return kept.length === 0 ? EMPTY_SRT : `${kept.join('\n')}\n`;
};
