import { extname } from 'node:path';
import type { ProcessRunner } from './process-runner';

/** True when the path already ends in .wav (case-insensitive). */
export function isWavPath(path: string): boolean {
  return extname(path).toLowerCase() === '.wav';
}

/** ffmpeg args: decode any audio to PCM WAV. */
export function buildNarrationWavNormalizeArgs(
  inputPath: string,
  outputPath: string,
): string[] {
  return ['-y', '-i', inputPath, '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '1', outputPath];
}

/**
 * Ensures `outputPath` is a WAV derived from `inputPath`.
 * No-op copy path when already WAV (caller may still want a stable name).
 */
export async function normalizeNarrationToWav(input: {
  readonly inputPath: string;
  readonly outputPath: string;
  readonly run: ProcessRunner;
  readonly signal?: AbortSignal;
}): Promise<string> {
  if (isWavPath(input.inputPath) && input.inputPath === input.outputPath) {
    return input.outputPath;
  }
  await input.run(
    'ffmpeg',
    buildNarrationWavNormalizeArgs(input.inputPath, input.outputPath),
    { signal: input.signal },
  );
  return input.outputPath;
}
