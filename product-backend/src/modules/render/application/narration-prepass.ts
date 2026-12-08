import { Inject, Injectable, Optional } from '@nestjs/common';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { rendersDir } from '../../../common/infrastructure/object-storage/storage-paths';
import type { RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import {
  VOICE_ENGINE,
  probeAudioDuration,
  type VoiceEngine,
} from '../infrastructure/edge-tts.voice-engine';
import { normalizeNarrationToWav } from '../infrastructure/narration-wav-normalize';
import {
  runProcessWithSpawn,
  type ProcessRunner,
} from '../infrastructure/process-runner';
import { narrateJob } from '../infrastructure/render-narration';

/** The job narration as a WAV made before the scenes are drawn. */
export interface PreparedNarration {
  readonly wavPath: string;
  readonly durationSeconds: number;
  readonly sceneSeconds?: readonly number[];
}

/** Rhubarb and the talking-head models read 16 kHz mono; it also keeps payloads small. */
export const buildNarrationSliceArgs = (
  wavPath: string,
  startSeconds: number,
  seconds: number,
  outputPath: string,
): string[] => [
  '-y',
  '-ss',
  startSeconds.toFixed(3),
  '-t',
  seconds.toFixed(3),
  '-i',
  wavPath,
  '-acodec',
  'pcm_s16le',
  '-ar',
  '16000',
  '-ac',
  '1',
  outputPath,
];

/**
 * Makes the narration before the animation when scenes are drawn by engines:
 * then each scene knows its exact length (the clip needs no stretching) and
 * the stretch of voice it shows, for lip sync. The engine later mixes the
 * same WAV, so what the characters say is what plays.
 */
@Injectable()
export class NarrationPrepass {
  private workspaceRoot = rendersDir();
  private runProcess: ProcessRunner = runProcessWithSpawn;
  private probeDuration: (audioPath: string) => Promise<number> = path =>
    probeAudioDuration(path);

  constructor(
    @Optional()
    @Inject(VOICE_ENGINE)
    private readonly voiceEngine: VoiceEngine | null = null,
  ) {}

  configure(options: {
    workspaceRoot?: string;
    runProcess?: ProcessRunner;
    probeDuration?: (audioPath: string) => Promise<number>;
  }): this {
    if (options.workspaceRoot) this.workspaceRoot = options.workspaceRoot;
    if (options.runProcess) this.runProcess = options.runProcess;
    if (options.probeDuration) this.probeDuration = options.probeDuration;
    return this;
  }

  /** Null when the job is silent or the voice fails: the scenes then use the text estimate. */
  async prepare(
    job: RenderJob,
    scenes: readonly RenderScene[],
    narrationPath: string | null,
    signal?: AbortSignal,
  ): Promise<PreparedNarration | null> {
    const directory = join(this.workspaceRoot, job.id);
    await mkdir(directory, { recursive: true });
    try {
      const deps = {
        voiceEngine: this.voiceEngine,
        runProcess: this.runProcess,
        probeDuration: this.probeDuration,
      };
      const narration = await narrateJob(
        deps,
        job,
        directory,
        scenes,
        narrationPath,
        signal,
      );
      if (narration === null) return null;
      const wavPath = join(directory, 'narration.wav');
      const audioPath = await normalizeNarrationToWav({
        inputPath: narration.audioPath,
        outputPath: wavPath,
        run: this.runProcess,
        signal,
      });
      return {
        wavPath: audioPath,
        durationSeconds: narration.durationSeconds,
        sceneSeconds: narration.sceneSeconds,
      };
    } catch (error) {
      if (signal?.aborted) throw error;
      process.stderr.write(
        `render ${job.id}: narration prepass skipped (${String(error).slice(0, 160)})\n`,
      );
      return null;
    }
  }

  /** The stretch of narration a scene shows, as a 16 kHz mono WAV next to the job. */
  async slice(
    job: RenderJob,
    narration: PreparedNarration,
    index: number,
    startSeconds: number,
    seconds: number,
  ): Promise<string> {
    const outputPath = join(
      this.workspaceRoot,
      job.id,
      `scene-${index + 1}-voice.wav`,
    );
    const start = Math.min(
      startSeconds,
      Math.max(0, narration.durationSeconds - 0.05),
    );
    await this.runProcess(
      'ffmpeg',
      buildNarrationSliceArgs(narration.wavPath, start, seconds, outputPath),
    );
    return outputPath;
  }
}
