import { Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';

/** Whether each program the render needs runs inside this image. */
export interface RenderToolsStatus {
  readonly ffmpeg: boolean;
  readonly ffprobe: boolean;
  readonly edgeTts: boolean;
}

const PROBE_TIMEOUT_MS = 3000;
const CACHE_MS = 5 * 60_000;

export type ToolRunner = (
  command: string,
  args: readonly string[],
) => Promise<boolean>;

const runsOk: ToolRunner = (command, args) =>
  new Promise(resolve => {
    execFile(command, [...args], { timeout: PROBE_TIMEOUT_MS }, error =>
      resolve(!error),
    );
  });

/**
 * Runs each tool once with `--version`-style flags and caches the answer: the
 * image does not change while the process lives, and Docker polls health often.
 */
@Injectable()
export class RenderToolsProbe {
  private cached: { at: number; status: RenderToolsStatus } | null = null;

  constructor(
    private readonly run: ToolRunner = runsOk,
    private readonly now: () => number = Date.now,
  ) {}

  async status(): Promise<RenderToolsStatus> {
    if (this.cached && this.now() - this.cached.at < CACHE_MS) {
      return this.cached.status;
    }
    const tts = process.env.RENDER_TTS_BIN ?? '.venv-voz/bin/edge-tts';
    const [ffmpeg, ffprobe, edgeTts] = await Promise.all([
      this.run('ffmpeg', ['-version']),
      this.run('ffprobe', ['-version']),
      this.run(tts, ['--help']),
    ]);
    const status = { ffmpeg, ffprobe, edgeTts };
    this.cached = { at: this.now(), status };
    return status;
  }
}
