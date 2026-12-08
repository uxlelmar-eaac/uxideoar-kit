/**
 * Draws a template frame by frame on a Skia canvas and pipes the raw pixels
 * to FFmpeg. Time is the frame index over the frame rate, so every clip is
 * exact to the frame and lasts exactly the scene's seconds.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createCanvas, type SKRSContext2D } from '@napi-rs/canvas';
import type { JobOutcome } from './jobs.ts';
import type { ScenePayload } from './payload.ts';
import { paletteFor, type Palette } from './theme.ts';

export interface FrameContext {
  readonly ctx: SKRSContext2D;
  readonly width: number;
  readonly height: number;
  /** Seconds since the start of the clip. */
  readonly t: number;
  readonly frame: number;
  readonly duration: number;
}

export interface TemplateSetup {
  readonly payload: ScenePayload;
  readonly palette: Palette;
  readonly frameCount: number;
}

export type DrawFrame = (frame: FrameContext) => void;
/** Prepares assets once (images, mouth cues), then returns the per-frame painter. */
export type Template = (setup: TemplateSetup) => Promise<DrawFrame>;

export const ffmpegPath = (): string => process.env.FFMPEG_PATH?.trim() || 'ffmpeg';

const encoderArgs = (width: number, height: number, fps: number, outPath: string): string[] => [
  '-hide_banner',
  '-loglevel',
  'error',
  '-y',
  '-f',
  'rawvideo',
  '-pix_fmt',
  'rgba',
  '-s',
  `${width}x${height}`,
  '-r',
  String(fps),
  '-i',
  'pipe:0',
  '-an',
  '-c:v',
  'libx264',
  '-preset',
  process.env.MOTION_X264_PRESET?.trim() || 'veryfast',
  '-crf',
  '19',
  '-pix_fmt',
  'yuv420p',
  '-movflags',
  '+faststart',
  outPath,
];

export const renderClip = async (payload: ScenePayload, template: Template, outPath: string): Promise<JobOutcome> => {
  const { width, height, framesPerSecond: fps } = payload;
  const frameCount = Math.max(1, Math.round(payload.seconds * fps));
  const draw = await template({ payload, palette: paletteFor(payload.visualStyleId), frameCount });
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const encoder = spawn(ffmpegPath(), encoderArgs(width, height, fps, outPath), { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  encoder.stderr.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-2000);
  });
  const exited = once(encoder, 'close') as Promise<[number | null]>;
  try {
    for (let frame = 0; frame < frameCount; frame += 1) {
      ctx.save();
      draw({ ctx, width, height, t: frame / fps, frame, duration: frameCount / fps });
      ctx.restore();
      const { data } = ctx.getImageData(0, 0, width, height);
      const pixels = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
      if (!encoder.stdin.write(pixels)) await once(encoder.stdin, 'drain');
    }
  } finally {
    encoder.stdin.end();
  }
  const [code] = await exited;
  if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${stderr.trim().slice(-300)}`);
  return { seconds: frameCount / fps, framesPerSecond: fps };
};
