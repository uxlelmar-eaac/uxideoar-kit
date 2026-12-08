import { access, copyFile, mkdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { VoiceEngine, VoiceRequest } from './edge-tts.voice-engine';
import { voiceCacheKey } from './scene-narration';

/** Shared by every job of the workspace, next to the job folders; the retention sweep ages it out. */
export const VOICE_CACHE_FOLDER = '_voice-cache';

export interface CachedVoice {
  readonly audioPath: string;
  /** edge-tts sentence timings of the clip; missing when the engine wrote none. */
  readonly subtitlesPath: string;
  readonly voiceId: string;
  /** Seconds the engine measured; null on a cached clip, which the caller probes. */
  readonly durationSeconds: number | null;
  /** True when the clip came from the cache and the voice engine was not called. */
  readonly isReused: boolean;
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * Reads `text` with the engine once per voice and text: a retry, another
 * format or a re-render of the same script finds the clip in the workspace
 * cache and copies it into the job instead of paying the voice again.
 */
export const synthesizeWithCache = async (
  engine: VoiceEngine,
  request: Omit<VoiceRequest, 'subtitlesPath'> & {
    readonly text: string;
    readonly outputPath: string;
  },
  jobDirectory: string,
): Promise<CachedVoice> => {
  const cacheDirectory = join(dirname(jobDirectory), VOICE_CACHE_FOLDER);
  await mkdir(cacheDirectory, { recursive: true });
  // A library voice re-reads after its pitch, speed or timbre change.
  const voiceTag = engine.voiceTag
    ? await engine.voiceTag(request.voiceId ?? null, request.ownerId ?? null)
    : (request.voiceId ?? null);
  const cachedAudio = join(
    cacheDirectory,
    `${voiceCacheKey(voiceTag, request.text)}.mp3`,
  );
  const cachedTimings = cachedAudio.replace(/\.mp3$/, '.srt');
  const subtitlesPath =
    request.outputPath.replace(/\.[a-z0-9]+$/i, '') + '.voice.srt';

  if (await exists(cachedAudio)) {
    await copyFile(cachedAudio, request.outputPath);
    await copyFile(cachedTimings, subtitlesPath).catch(() => undefined);
    return {
      audioPath: request.outputPath,
      subtitlesPath,
      voiceId: request.voiceId ?? 'default',
      durationSeconds: null,
      isReused: true,
    };
  }

  const result = await engine.synthesize({ ...request, subtitlesPath });
  // Copy into the cache through a temporary name: a half-written clip must never be reused.
  // The cache only saves money; failing to fill it never fails the render.
  const pendingAudio = `${cachedAudio}.${process.pid}.tmp`;
  try {
    await copyFile(subtitlesPath, cachedTimings).catch(() => undefined);
    await copyFile(result.audioPath, pendingAudio);
    await rename(pendingAudio, cachedAudio);
  } catch {
    await rm(pendingAudio, { force: true });
  }
  return {
    audioPath: result.audioPath,
    subtitlesPath,
    voiceId: result.voiceId,
    durationSeconds: result.durationSeconds,
    isReused: false,
  };
};
