import { join } from 'node:path';
import type { RenderCaptionWord, RenderJob } from '../domain/render-job.type';
import {
  storyboardToScript,
  type RenderScene,
} from '../domain/render-storyboard';
import type { VoiceEngine } from './edge-tts.voice-engine';
import { synthesizeWithCache } from './narration-cache';
import { isWavPath, normalizeNarrationToWav } from './narration-wav-normalize';
import {
  readNarrationWords,
  saveNarrationWords,
  wordsFromVoiceSubtitles,
} from './narration-words';
import type { ProcessRunner } from './process-runner';
import {
  narrateScenes,
  readSceneTiming,
  wantsSceneNarration,
} from './scene-narration';

export interface JobNarration {
  readonly audioPath: string;
  readonly durationSeconds: number;
  readonly voiceId: string;
  /** Each scene's seconds when the voice was read scene by scene. */
  readonly sceneSeconds?: readonly number[];
  /** Word timings when the render read the voice itself (for the subtitles). */
  readonly words?: readonly RenderCaptionWord[];
}

export interface NarrationDependencies {
  readonly voiceEngine: VoiceEngine | null;
  readonly runProcess: ProcessRunner;
  readonly probeDuration: (audioPath: string) => Promise<number>;
}

/**
 * The narration of a job: the uploaded (or pre-rendered) file normalised to
 * WAV, or the voice engine reading the storyboard. Null when the job is silent.
 */
export const narrateJob = async (
  deps: NarrationDependencies,
  job: RenderJob,
  jobDirectory: string,
  scenes: readonly RenderScene[],
  narrationPath: string | null,
  signal?: AbortSignal,
): Promise<JobNarration | null> => {
  if (narrationPath !== null) {
    const wavPath = join(jobDirectory, 'narration.wav');
    const audioPath = isWavPath(narrationPath)
      ? narrationPath
      : await normalizeNarrationToWav({
          inputPath: narrationPath,
          outputPath: wavPath,
          run: deps.runProcess,
          signal,
        });
    return {
      audioPath,
      durationSeconds: await deps.probeDuration(audioPath),
      voiceId: 'uploaded',
      sceneSeconds: await readSceneTiming(jobDirectory, scenes.length),
      words: await readNarrationWords(jobDirectory),
    };
  }
  if (!job.source.voiceEnabled || deps.voiceEngine === null) {
    return null;
  }
  if (wantsSceneNarration(scenes)) {
    return narrateScenes(deps, job, jobDirectory, scenes, signal);
  }
  const voice = await synthesizeWithCache(
    deps.voiceEngine,
    {
      text: storyboardToScript({ scenes }),
      outputPath: join(jobDirectory, 'narration.mp3'),
      voiceId: job.source.voiceId,
      ownerId: job.ownerId,
      signal,
    },
    jobDirectory,
  );
  const words = await wordsFromVoiceSubtitles(voice.subtitlesPath);
  if (words.length > 0) await saveNarrationWords(jobDirectory, words);
  return {
    audioPath: voice.audioPath,
    durationSeconds:
      voice.durationSeconds ?? (await deps.probeDuration(voice.audioPath)),
    voiceId: voice.voiceId,
    words,
  };
};
