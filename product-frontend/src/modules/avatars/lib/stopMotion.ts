import type { OverlayPlacement, OverlaySegment, Viseme } from '../api/avatarOverlay.api';

/**
 * Browser copy of the backend's stop-motion plan (avatars/domain/stop-motion.plan.ts)
 * so the preview shows the same frames the FFmpeg pass will compose.
 */
export const STOP_MOTION_FPS = 12;
export const TALK_ANGLES = ['three_quarter_left', 'three_quarter_right'];

const VISEME_SLOT: Record<Viseme, string> = {
  A: 'mouth_A',
  B: 'mouth_B',
  C: 'mouth_C',
  D: 'mouth_D',
  E: 'mouth_E',
  F: 'mouth_F',
  G: 'mouth_B',
  H: 'mouth_C',
  X: 'mouth_A',
};
const OPEN = new Set<Viseme>(['C', 'D', 'E', 'H']);
const CLOSED = new Set<Viseme>(['A', 'X']);
const BLINK = ['blink_half', 'blink_closed', 'blink_half'];

export const seededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const jitterOffset = (tick: number): { dx: number; dy: number } => ({
  dx: Math.round(Math.sin(tick * 91.7) * 1.4),
  dy: Math.round(Math.sin(tick * 47.3 + 1.3) * 1.4),
});

export interface PlanInput {
  duration: number;
  visemes: readonly Viseme[];
  approved: ReadonlySet<string>;
  segments: readonly OverlaySegment[];
  seed?: number;
}

const pick = (approved: ReadonlySet<string>, ...slots: string[]): string =>
  slots.find(slot => approved.has(slot)) ?? 'frontal';

const shotSlot = (segment: OverlaySegment, t: number): string => {
  const slots = segment.shotSlots ?? [];
  if (slots.length <= 1) return slots[0] ?? 'frontal';
  const hold = segment.secondsPerShot ?? (segment.end - segment.start) / slots.length;
  return slots[Math.floor((t - segment.start) / Math.max(hold, 1e-3)) % slots.length];
};

/** One slot per tick, 12 per second: mouths, blinks and shot segments. */
export const planFrames = (input: PlanInput): string[] => {
  const ticks = Math.max(1, Math.ceil(input.duration * STOP_MOTION_FPS - 1e-6));
  const random = seededRandom(input.seed ?? 7);
  const canBlink = input.approved.has('blink_half') && input.approved.has('blink_closed');
  let nextBlink = Math.round((2 + random() * 2.5) * STOP_MOTION_FPS);
  let blinkLeft = 0;
  const frames: string[] = [];
  for (let tick = 0; tick < ticks; tick += 1) {
    const t = tick / STOP_MOTION_FPS;
    const segment = input.segments.find(item => t >= item.start && t < item.end);
    if (segment?.mode === 'shot') {
      frames.push(shotSlot(segment, t));
      blinkLeft = 0;
      continue;
    }
    const viseme = input.visemes[tick] ?? 'X';
    const angle = segment?.shotSlots?.[0];
    if (canBlink && !angle && blinkLeft === 0 && tick >= nextBlink) {
      if (CLOSED.has(viseme)) blinkLeft = BLINK.length;
      else if (tick - nextBlink > STOP_MOTION_FPS) nextBlink = tick + STOP_MOTION_FPS;
    }
    if (blinkLeft > 0) {
      frames.push(BLINK[BLINK.length - blinkLeft]);
      blinkLeft -= 1;
      if (blinkLeft === 0) nextBlink = tick + Math.round((2.5 + random() * 2.5) * STOP_MOTION_FPS);
      continue;
    }
    if (angle && TALK_ANGLES.includes(angle) && input.approved.has(angle)) {
      frames.push(OPEN.has(viseme) ? pick(input.approved, `${angle}_mouth_open`, angle) : angle);
    } else {
      frames.push(pick(input.approved, VISEME_SLOT[viseme], 'mouth_A', 'frontal'));
    }
  }
  return frames;
};

const SIZE: Record<OverlayPlacement, number> = {
  'corner-br': 0.5,
  'corner-bl': 0.5,
  pip: 0.32,
  'lower-third': 0.42,
  full: 1,
};

/** Box of the avatar as fractions of the frame, like the FFmpeg placements. */
export const placementStyle = (
  placement: OverlayPlacement,
  scale: number,
  width: number,
  height: number,
): {
  height: number;
  left?: number;
  right?: number;
  top?: number;
  bottom?: number;
  center?: boolean;
} => {
  const short = Math.min(width, height);
  const box = Math.min(height, short * SIZE[placement] * scale) / height;
  switch (placement) {
    case 'corner-bl':
      return { height: box, left: 0.03, bottom: 0 };
    case 'pip':
      return { height: box, left: 0.04, top: 0.04 };
    case 'lower-third':
      return { height: box, left: 0.06, bottom: 0 };
    case 'full':
      return { height: box, bottom: 0, center: true };
    default:
      return { height: box, right: 0.03, bottom: 0 };
  }
};

/** Segments sorted, clipped to the video and without overlaps (the first wins). */
export const tidySegments = (
  segments: readonly OverlaySegment[],
  duration: number,
): OverlaySegment[] => {
  const sorted = [...segments]
    .map(segment => ({
      ...segment,
      start: Math.max(0, segment.start),
      end: Math.min(duration, segment.end),
    }))
    .filter(segment => segment.end > segment.start)
    .sort((a, b) => a.start - b.start);
  const out: OverlaySegment[] = [];
  for (const segment of sorted) {
    const last = out[out.length - 1];
    if (last && segment.start < last.end) {
      if (segment.end <= last.end) continue;
      out.push({ ...segment, start: last.end });
    } else out.push(segment);
  }
  return out;
};

/**
 * Width of the preview stage so it keeps the video's shape under the 70vh cap:
 * a 9:16 render capped by height would otherwise stay full width, and the
 * avatar would sit on the letterbox instead of on the video.
 */
export const previewStageWidth = (videoWidth: number, videoHeight: number): string =>
  `min(100%, calc(70vh * ${videoWidth} / ${videoHeight}))`;
