import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { SubtitleCue } from '../../../shared/subtitle-style';
import {
  cuesForPass,
  readTimedCues,
} from '../infrastructure/subtitle-final-pass';

/**
 * The cues the final pass burns: the delivered (maybe edited) .srt with the
 * narration's word timings saved next to it, so the preview times the active
 * word exactly like the video.
 */
export const subtitleCuesOf = async (srtPath: string): Promise<SubtitleCue[]> =>
  cuesForPass(
    await readFile(srtPath, 'utf8'),
    await readTimedCues(dirname(srtPath)),
  );
