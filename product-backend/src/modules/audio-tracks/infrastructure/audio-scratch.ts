import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { probeAudioDuration } from '../../render/infrastructure/edge-tts.voice-engine';
import { runProcessWithSpawn, type ProcessRunner } from '../../render/infrastructure/process-runner';

const scratchRoot = (): string => process.env.AUDIO_SCRATCH_DIR ?? join(tmpdir(), 'uxideoar-audio');

/** A throwaway folder for one take or one mix; `dispose` removes it whatever happened. */
export class AudioScratch {
  private constructor(readonly directory: string) {}

  static async open(): Promise<AudioScratch> {
    const directory = join(scratchRoot(), randomUUID());
    await mkdir(directory, { recursive: true });
    return new AudioScratch(directory);
  }

  path(name: string): string {
    return join(this.directory, name);
  }

  async write(name: string, bytes: Buffer): Promise<string> {
    const target = this.path(name);
    await writeFile(target, bytes);
    return target;
  }

  read(path: string): Promise<Buffer> {
    return readFile(path);
  }

  /** Null when the file is missing: edge-tts may skip subtitles on some versions. */
  readText(path: string): Promise<string | null> {
    return readFile(path, 'utf8').catch(() => null);
  }

  async durationMs(path: string): Promise<number> {
    return Math.round((await probeAudioDuration(path)) * 1000);
  }

  ffmpeg(args: readonly string[], run: ProcessRunner = runProcessWithSpawn): Promise<void> {
    return run('ffmpeg', args);
  }

  dispose(): Promise<void> {
    return rm(this.directory, { recursive: true, force: true });
  }
}
