import { Injectable } from '@nestjs/common';
import { narrationVoiceOrDefault } from '../domain/render-job.type';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Token so the render engine depends on the port, not on edge-tts. */
export const VOICE_ENGINE = 'VoiceEngine';

export interface VoiceRequest {
  readonly text: string;
  readonly outputPath: string;
  readonly voiceId?: string | null;
  /** Signed percentage, `+10%`. */
  readonly rate?: string;
  /** Signed hertz, `-5Hz`. */
  readonly pitch?: string;
  /** Where edge-tts writes its word timings, when the caller wants captions. */
  readonly subtitlesPath?: string;
  /** Whose library a `lib:<id>` voice must belong to. */
  readonly ownerId?: number | null;
  readonly signal?: AbortSignal;
}

export interface VoiceResult {
  readonly audioPath: string;
  readonly durationSeconds: number;
  readonly voiceId: string;
}

export interface VoiceEngine {
  synthesize(request: VoiceRequest): Promise<VoiceResult>;
  /** Cache tag of a voice; library voices change when their settings do. */
  voiceTag?(
    voiceId: string | null | undefined,
    ownerId?: number | null,
  ): Promise<string>;
}

/** Runs a command and returns its stdout; injected so tests never shell out. */
export type CommandRunner = (command: string, args: readonly string[]) => Promise<string>;

export const runCommandWithSpawn: CommandRunner = (command, args) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0
        ? resolve(stdout)
        : reject(new Error(`${command} exited with code ${code}: ${stderr.trim().slice(0, 200)}`)),
    );
  });

/** ffprobe reads the real length so the video never outruns the narration. */
export const probeAudioDuration = async (
  audioPath: string,
  run: CommandRunner = runCommandWithSpawn,
): Promise<number> => {
  const stdout = await run('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=nw=1:nk=1',
    audioPath,
  ]);
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error(`Could not measure narration duration for ${audioPath}`);
  }
  return seconds;
};

/**
 * Narration with edge-tts, the same free tool the inspiration project uses.
 * It is invoked as a child process: no code is copied from that project.
 */
@Injectable()
export class EdgeTtsVoiceEngine implements VoiceEngine {
  /** edge-tts falla de forma intermitente: un reintento corto lo cubre. */
  private static readonly ATTEMPTS = 3;
  private static readonly RETRY_DELAY_MS = 2_500;

  private binary = process.env.RENDER_TTS_BIN ?? '.venv-voz/bin/edge-tts';
  private voiceId = process.env.RENDER_VOICE ?? 'es-MX-JorgeNeural';
  private runCommand: CommandRunner = runCommandWithSpawn;

  /** No constructor parameters: Nest must build it without tokens. */
  /** A requested id outside the catalog never reaches the binary. */
  private voiceFor(requested: string | null | undefined): string {
    return narrationVoiceOrDefault(requested, this.voiceId);
  }

  configure(options: { binary?: string; voiceId?: string; runCommand?: CommandRunner }): this {
    if (options.binary) this.binary = options.binary;
    if (options.voiceId) this.voiceId = options.voiceId;
    if (options.runCommand) this.runCommand = options.runCommand;
    return this;
  }

  async synthesize(request: VoiceRequest): Promise<VoiceResult> {
    await mkdir(dirname(request.outputPath), { recursive: true });
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= EdgeTtsVoiceEngine.ATTEMPTS; attempt += 1) {
      try {
        // `--rate=-10%` keeps the sign from being read as another flag.
        await this.runCommand(this.binary, [
          '--voice',
          this.voiceFor(request.voiceId),
          ...(request.rate ? [`--rate=${request.rate}`] : []),
          ...(request.pitch ? [`--pitch=${request.pitch}`] : []),
          '--text',
          request.text,
          '--write-media',
          request.outputPath,
          ...(request.subtitlesPath ? ['--write-subtitles', request.subtitlesPath] : []),
        ]);
        const durationSeconds = await this.measureDuration(request.outputPath);
        return { audioPath: request.outputPath, durationSeconds, voiceId: this.voiceFor(request.voiceId) };
      } catch (error) {
        lastError = error;
        if (attempt < EdgeTtsVoiceEngine.ATTEMPTS) {
          // Espera creciente: el servicio limita por ráfagas, no por minuto.
          const wait = EdgeTtsVoiceEngine.RETRY_DELAY_MS * attempt;
          await new Promise((resolve) => setTimeout(resolve, wait));
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Narration failed');
  }

  /** ffprobe reads the real length so the video never outruns the narration. */
  private async measureDuration(audioPath: string): Promise<number> {
    return probeAudioDuration(audioPath, (command, args) => this.runCommand(command, args));
  }
}
