import { createHash } from 'node:crypto';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RenderCaptionWord, RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import { saveNarrationWords, sceneWords } from './narration-words';
import type { NarrationDependencies } from './render-narration';

/** Where each scene's seconds are kept so a later step of the job reuses them. */
export const SCENE_TIMING_FILE = 'narration-scenes.json';
/** Breath after each scene's voice so sentences do not run into the cut. */
const TAIL_SECONDS = 0.4;

/** The voice is read scene by scene once any scene has its timing tuned. */
export const wantsSceneNarration = (scenes: readonly RenderScene[]): boolean =>
  scenes.length > 0 && scenes.some(scene => scene.voicePauseMs !== undefined);

/** Seconds a scene holds: its pause, its voice and a breath, or its fixed length if longer. */
export const sceneSecondsFor = (
  scene: RenderScene,
  speechSeconds: number,
): number =>
  Math.max(
    1,
    scene.durationSeconds ?? 0,
    Math.ceil((scene.voicePauseMs ?? 0) / 1000 + speechSeconds + TAIL_SECONDS),
  );

/** Same voice and same text give the same file, so untouched scenes are not read again. */
export const voiceCacheKey = (
  voiceId: string | null | undefined,
  text: string,
): string =>
  createHash('sha256')
    .update(`${voiceId ?? 'default'}|${text}`)
    .digest('hex');

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

export interface SceneNarration {
  readonly audioPath: string;
  readonly durationSeconds: number;
  readonly voiceId: string;
  readonly sceneSeconds: number[];
  readonly words: RenderCaptionWord[];
}

/**
 * One voice clip per scene (cached by voice and text in the workspace), each
 * delayed by the scene's pause and padded to the scene's seconds, then joined.
 */
export const narrateScenes = async (
  deps: NarrationDependencies,
  job: RenderJob,
  jobDirectory: string,
  scenes: readonly RenderScene[],
  signal?: AbortSignal,
): Promise<SceneNarration | null> => {
  const engine = deps.voiceEngine;
  if (!job.source.voiceEnabled || engine === null) return null;
  const cacheDirectory = join(dirname(jobDirectory), '_voice-cache');
  await mkdir(cacheDirectory, { recursive: true });
  await mkdir(jobDirectory, { recursive: true });
  const voiceId = job.source.voiceId ?? null;
  const sceneSeconds: number[] = [];
  const segments: string[] = [];
  const words: RenderCaptionWord[] = [];
  let sceneStartMs = 0;
  let usedVoice = voiceId ?? 'default';
  // A library voice re-reads its scenes after its pitch, speed or timbre change.
  const voiceTag = engine.voiceTag
    ? await engine.voiceTag(voiceId, job.ownerId)
    : voiceId;
  for (const scene of scenes) {
    const cached = join(
      cacheDirectory,
      `${voiceCacheKey(voiceTag, scene.text)}.mp3`,
    );
    // The sentence timings travel with the cached clip (same voice, same text).
    const cachedTimings = cached.replace(/\.mp3$/, '.srt');
    if (!(await exists(cached))) {
      const partial = join(jobDirectory, `voice-${scene.index}.mp3`);
      const partialTimings = join(jobDirectory, `voice-${scene.index}.srt`);
      const result = await engine.synthesize({
        text: scene.text,
        outputPath: partial,
        voiceId,
        ownerId: job.ownerId,
        subtitlesPath: partialTimings,
        signal,
      });
      usedVoice = result.voiceId;
      await rename(partialTimings, cachedTimings).catch(() => undefined);
      await rename(result.audioPath, cached);
    }
    const speechSeconds = await deps.probeDuration(cached);
    const seconds = sceneSecondsFor(scene, speechSeconds);
    const segment = join(jobDirectory, `voice-scene-${scene.index}.wav`);
    const pause = scene.voicePauseMs ?? 0;
    await deps.runProcess(
      'ffmpeg',
      [
        '-y',
        '-i',
        cached,
        '-af',
        `adelay=${pause}:all=1,apad`,
        '-t',
        String(seconds),
        '-ar',
        '44100',
        '-ac',
        '1',
        '-acodec',
        'pcm_s16le',
        segment,
      ],
      { signal },
    );
    words.push(
      ...(await sceneWords(
        cachedTimings,
        scene.text,
        speechSeconds * 1000,
        sceneStartMs + pause,
      )),
    );
    sceneStartMs += seconds * 1000;
    sceneSeconds.push(seconds);
    segments.push(segment);
  }
  const listPath = join(jobDirectory, 'voice-scenes.txt');
  await writeFile(
    listPath,
    segments.map(path => `file '${path.replace(/'/g, "'\\''")}'`).join('\n'),
  );
  const audioPath = join(jobDirectory, 'narration-scenes.wav');
  await deps.runProcess(
    'ffmpeg',
    [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c',
      'copy',
      audioPath,
    ],
    { signal },
  );
  await writeFile(
    join(jobDirectory, SCENE_TIMING_FILE),
    JSON.stringify(sceneSeconds),
  );
  if (words.length > 0) await saveNarrationWords(jobDirectory, words);
  return {
    audioPath,
    durationSeconds: sceneSeconds.reduce((sum, seconds) => sum + seconds, 0),
    voiceId: usedVoice,
    sceneSeconds,
    words,
  };
};

/** The seconds a previous step of this job wrote, when they fit these scenes. */
export const readSceneTiming = async (
  jobDirectory: string,
  sceneCount: number,
): Promise<number[] | undefined> => {
  try {
    const parsed: unknown = JSON.parse(
      await readFile(join(jobDirectory, SCENE_TIMING_FILE), 'utf8'),
    );
    return Array.isArray(parsed) &&
      parsed.length === sceneCount &&
      parsed.every(value => Number.isInteger(value) && value > 0)
      ? (parsed as number[])
      : undefined;
  } catch {
    return undefined;
  }
};
