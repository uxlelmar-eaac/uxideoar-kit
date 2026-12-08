import { STOP_MOTION_FPS, type FrameRun } from '../domain/stop-motion.plan';

export const OVERLAY_PLACEMENTS = [
  'corner-br',
  'corner-bl',
  'pip',
  'lower-third',
  'full',
] as const;
export type OverlayPlacement = (typeof OVERLAY_PLACEMENTS)[number];

export const OVERLAY_SCALE_MIN = 0.4;
export const OVERLAY_SCALE_MAX = 2;

export const parsePlacement = (raw: unknown): OverlayPlacement =>
  (OVERLAY_PLACEMENTS as readonly string[]).includes(raw as string)
    ? (raw as OverlayPlacement)
    : 'corner-br';

export const clampScale = (raw: unknown): number => {
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : 1;
  return Math.min(OVERLAY_SCALE_MAX, Math.max(OVERLAY_SCALE_MIN, value));
};

export interface OverlayBox {
  /** Height of the avatar in output pixels (even); width keeps the aspect. */
  readonly height: number;
  /** FFmpeg overlay expressions, in terms of W, H, w and h. */
  readonly x: string;
  readonly y: string;
}

/** Share of the frame's short side the avatar takes at scale 1. */
const SIZE: Readonly<Record<OverlayPlacement, number>> = {
  'corner-br': 0.5,
  'corner-bl': 0.5,
  pip: 0.32,
  'lower-third': 0.42,
  full: 1,
};

/**
 * Where the avatar goes. Sizes are a share of the frame's short side and
 * margins a share of each axis, so the same placement works in 9:16 and 16:9.
 * Shots are bottom-anchored busts, so most placements sit on the bottom edge.
 */
export const placementBox = (
  placement: OverlayPlacement,
  scale: number,
  width: number,
  height: number,
): OverlayBox => {
  const short = Math.min(width, height);
  const raw = Math.min(height, short * SIZE[placement] * clampScale(scale));
  const boxHeight = Math.max(2, Math.round(raw / 2) * 2);
  switch (placement) {
    case 'corner-bl':
      return { height: boxHeight, x: '0.03*W', y: 'H-h' };
    case 'pip':
      return { height: boxHeight, x: '0.04*W', y: '0.04*H' };
    case 'lower-third':
      return { height: boxHeight, x: '0.06*W', y: 'H-h' };
    case 'full':
      return { height: boxHeight, x: '(W-w)/2', y: 'H-h' };
    default:
      return { height: boxHeight, x: 'W-w-0.03*W', y: 'H-h' };
  }
};

/** The same wobble as `jitterOffset`, as an FFmpeg expression of time. */
const wobble = (factor: number, phase: number): string =>
  `round(1.4*sin(floor(t*${STOP_MOTION_FPS}+0.0001)*${factor}+${phase}))`;

/** Concat list of the shot PNGs, one entry per run of equal frames. */
export const buildConcatList = (
  runs: readonly FrameRun[],
  fileOf: (slot: string) => string,
): string => {
  const lines = ['ffconcat version 1.0'];
  for (const run of runs) {
    lines.push(`file '${fileOf(run.slot)}'`);
    lines.push(`duration ${(run.ticks / STOP_MOTION_FPS).toFixed(6)}`);
  }
  const last = runs[runs.length - 1];
  // The concat demuxer drops the last duration unless the file repeats.
  if (last) lines.push(`file '${fileOf(last.slot)}'`);
  return `${lines.join('\n')}\n`;
};

export interface OverlayArgsInput {
  readonly videoPath: string;
  readonly listPath: string;
  readonly outputPath: string;
  readonly box: OverlayBox;
  readonly jitter: boolean;
  readonly duration: number;
}

/** One FFmpeg pass: the RGBA shot sequence over the untouched base video. */
export const buildOverlayArgs = (input: OverlayArgsInput): string[] => {
  const x = input.jitter ? `${input.box.x}+${wobble(91.7, 0)}` : input.box.x;
  const y = input.jitter ? `${input.box.y}+${wobble(47.3, 1.3)}` : input.box.y;
  const filter =
    `[1:v]format=rgba,scale=-2:${input.box.height}:flags=lanczos[av];` +
    `[0:v][av]overlay=x='${x}':y='${y}':eof_action=pass:format=auto,format=yuv420p[out]`;
  return [
    '-y',
    '-v',
    'error',
    '-i',
    input.videoPath,
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    input.listPath,
    '-filter_complex',
    filter,
    '-map',
    '[out]',
    '-map',
    '0:a?',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '18',
    '-c:a',
    'copy',
    '-t',
    input.duration.toFixed(3),
    '-movflags',
    '+faststart',
    input.outputPath,
  ];
};
