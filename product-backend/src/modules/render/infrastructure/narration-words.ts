/**
 * Word timings of the narration the render reads itself. edge-tts writes one
 * subtitle per sentence; the words are spread inside each sentence by length,
 * the same rule as the voice takes of the audio studio.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  wordsFromSubtitles,
  wordsSpreadOver,
} from '../../audio-tracks/domain/captions';
import type { RenderCaptionWord } from '../domain/render-job.type';

/** Kept next to the job so the engine reuses what the narration prepass read. */
export const NARRATION_WORDS_FILE = 'narration-words.json';

/** Words of an edge-tts subtitle file, moved by `offsetMs`; none when it is missing. */
export const wordsFromVoiceSubtitles = async (
  path: string,
  offsetMs = 0,
): Promise<RenderCaptionWord[]> => {
  const content = await readFile(path, 'utf8').catch(() => '');
  return wordsFromSubtitles(content).map(word => ({
    text: word.text,
    startMs: word.startMs + offsetMs,
    endMs: word.endMs + offsetMs,
  }));
};

export const saveNarrationWords = (
  jobDirectory: string,
  words: readonly RenderCaptionWord[],
): Promise<void> =>
  writeFile(
    join(jobDirectory, NARRATION_WORDS_FILE),
    JSON.stringify(words),
    'utf8',
  );

/** The words a previous step of this job saved, if any. */
export const readNarrationWords = async (
  jobDirectory: string,
): Promise<RenderCaptionWord[] | undefined> => {
  try {
    const parsed: unknown = JSON.parse(
      await readFile(join(jobDirectory, NARRATION_WORDS_FILE), 'utf8'),
    );
    if (!Array.isArray(parsed)) return undefined;
    const words = parsed.filter(
      (word): word is RenderCaptionWord =>
        typeof word === 'object' &&
        word !== null &&
        typeof (word as RenderCaptionWord).text === 'string' &&
        Number.isFinite((word as RenderCaptionWord).startMs) &&
        Number.isFinite((word as RenderCaptionWord).endMs),
    );
    return words.length > 0 ? words : undefined;
  } catch {
    return undefined;
  }
};

/** The first list that has words: the user's or audio track's, then the voice's. */
export const firstWords = (
  ...lists: (readonly RenderCaptionWord[] | null | undefined)[]
): readonly RenderCaptionWord[] | null =>
  lists.find(list => list !== null && list !== undefined && list.length > 0) ??
  null;

/** A scene's words: its voice timings, or spread over its voice when it has none. */
export const sceneWords = async (
  timingsPath: string,
  text: string,
  speechMs: number,
  offsetMs: number,
): Promise<RenderCaptionWord[]> => {
  const timed = await wordsFromVoiceSubtitles(timingsPath, offsetMs);
  if (timed.length > 0) return timed;
  return wordsSpreadOver(text, speechMs).map(word => ({
    text: word.text,
    startMs: word.startMs + offsetMs,
    endMs: word.endMs + offsetMs,
  }));
};
