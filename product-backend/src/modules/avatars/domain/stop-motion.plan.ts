/**
 * Stop-motion plan: which approved shot shows at each tick. Shots change
 * "on twos" (12 changes per second at 24 fps), `talk` segments follow the
 * mouth track with blinks, `shot` segments hold one pose or step through a
 * sequence. The plan is pure, so the browser preview and the FFmpeg pass
 * read the very same frames.
 */
import {
  CLOSED_VISEMES,
  OPEN_VISEMES,
  VISEME_SLOT,
  type Viseme,
} from './stop-motion.visemes';

export const STOP_MOTION_FPS = 12;
export const MAX_SEGMENTS = 200;
export const TALK_ANGLES = ['three_quarter_left', 'three_quarter_right'];

export type SegmentMode = 'talk' | 'shot';

export interface OverlaySegment {
  readonly start: number;
  readonly end: number;
  readonly mode: SegmentMode;
  /** `shot`: the pose or sequence; `talk`: an optional 3/4 angle. */
  readonly shotSlots?: readonly string[];
  /** `shot` sequences: seconds each shot holds (default: split evenly). */
  readonly secondsPerShot?: number;
}

export interface StopMotionInput {
  readonly duration: number;
  readonly visemes: readonly Viseme[];
  readonly approved: ReadonlySet<string>;
  readonly segments: readonly OverlaySegment[];
  readonly seed?: number;
  readonly blinks?: boolean;
}

export interface StopMotionPlan {
  readonly fps: number;
  readonly duration: number;
  readonly frames: readonly string[];
}

export class StopMotionPlanError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'StopMotionPlanError';
  }
}

const num = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/** Validates user segments: inside the video, ordered, without overlaps. */
export const parseSegments = (
  raw: unknown,
  duration: number,
): OverlaySegment[] => {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_SEGMENTS)
    throw new StopMotionPlanError('INVALID_SEGMENTS', 'Tramos inválidos.');
  const segments = raw.map((item: unknown): OverlaySegment => {
    const value = (item ?? {}) as Record<string, unknown>;
    const start = num(value.start);
    const end = num(value.end);
    const mode = value.mode === 'shot' ? 'shot' : 'talk';
    if (start === null || end === null || start < 0 || end <= start)
      throw new StopMotionPlanError('INVALID_SEGMENTS', 'Tramo sin tiempos.');
    const slots = Array.isArray(value.shotSlots)
      ? value.shotSlots.filter(
          (slot): slot is string => typeof slot === 'string',
        )
      : [];
    if (mode === 'shot' && slots.length === 0)
      throw new StopMotionPlanError(
        'INVALID_SEGMENTS',
        'Un tramo de toma necesita al menos una toma.',
      );
    const hold = num(value.secondsPerShot);
    return {
      start: Math.min(start, duration),
      end: Math.min(end, duration),
      mode,
      shotSlots: slots.slice(0, 24),
      ...(hold && hold > 0 ? { secondsPerShot: hold } : {}),
    };
  });
  segments.sort((a, b) => a.start - b.start);
  segments.forEach((segment, index) => {
    const previous = segments[index - 1];
    if (previous && segment.start < previous.end - 1e-6)
      throw new StopMotionPlanError(
        'OVERLAPPING_SEGMENTS',
        'Los tramos no pueden encimarse.',
      );
  });
  return segments.filter(segment => segment.end > segment.start);
};

/** Shots a set of segments needs approved, besides the talking ones. */
export const slotsUsedBy = (segments: readonly OverlaySegment[]): string[] => [
  ...new Set(segments.flatMap(segment => segment.shotSlots ?? [])),
];

/** Deterministic PRNG (mulberry32) so the same inputs give the same plan. */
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

/** ±1 px of hand-made wobble per tick, the same in FFmpeg and the preview. */
export const jitterOffset = (tick: number): { dx: number; dy: number } => ({
  dx: Math.round(Math.sin(tick * 91.7) * 1.4),
  dy: Math.round(Math.sin(tick * 47.3 + 1.3) * 1.4),
});

const segmentAt = (
  segments: readonly OverlaySegment[],
  t: number,
): OverlaySegment | null =>
  segments.find(segment => t >= segment.start && t < segment.end) ?? null;

const pick = (approved: ReadonlySet<string>, ...slots: string[]): string =>
  slots.find(slot => approved.has(slot)) ?? 'frontal';

const talkSlot = (
  input: StopMotionInput,
  viseme: Viseme,
  angle: string | undefined,
): string => {
  if (angle && TALK_ANGLES.includes(angle) && input.approved.has(angle)) {
    return OPEN_VISEMES.has(viseme)
      ? pick(input.approved, `${angle}_mouth_open`, angle)
      : angle;
  }
  return pick(input.approved, VISEME_SLOT[viseme], 'mouth_A', 'frontal');
};

const shotSlot = (segment: OverlaySegment, t: number): string => {
  const slots = segment.shotSlots ?? [];
  if (slots.length <= 1) return slots[0] ?? 'frontal';
  const hold =
    segment.secondsPerShot ?? (segment.end - segment.start) / slots.length;
  const index = Math.floor((t - segment.start) / Math.max(hold, 1e-3));
  return slots[index % slots.length];
};

const BLINK = ['blink_half', 'blink_closed', 'blink_half'];

/** Frames of one plan: a slot per tick, blinks laid over closed mouths. */
export const planStopMotion = (input: StopMotionInput): StopMotionPlan => {
  const fps = STOP_MOTION_FPS;
  const ticks = Math.max(1, Math.ceil(input.duration * fps - 1e-6));
  const random = seededRandom(input.seed ?? 7);
  const canBlink =
    input.blinks !== false &&
    input.approved.has('blink_half') &&
    input.approved.has('blink_closed');
  let nextBlink = Math.round((2 + random() * 2.5) * fps);
  let blinkLeft = 0;
  const frames: string[] = [];
  for (let tick = 0; tick < ticks; tick += 1) {
    const t = tick / fps;
    const segment = segmentAt(input.segments, t);
    if (segment?.mode === 'shot') {
      frames.push(shotSlot(segment, t));
      blinkLeft = 0;
      continue;
    }
    const viseme = input.visemes[tick] ?? 'X';
    const angle = segment?.shotSlots?.[0];
    if (canBlink && !angle && blinkLeft === 0 && tick >= nextBlink) {
      if (CLOSED_VISEMES.has(viseme)) blinkLeft = BLINK.length;
      else if (tick - nextBlink > fps) nextBlink = tick + fps;
    }
    if (blinkLeft > 0) {
      frames.push(BLINK[BLINK.length - blinkLeft]);
      blinkLeft -= 1;
      if (blinkLeft === 0)
        nextBlink = tick + Math.round((2.5 + random() * 2.5) * fps);
      continue;
    }
    frames.push(talkSlot(input, viseme, angle));
  }
  return { fps, duration: input.duration, frames };
};

export interface FrameRun {
  readonly slot: string;
  readonly ticks: number;
}

/** Consecutive equal frames merged, for an FFmpeg concat list. */
export const frameRuns = (frames: readonly string[]): FrameRun[] => {
  const runs: FrameRun[] = [];
  for (const slot of frames) {
    const last = runs[runs.length - 1];
    if (last && last.slot === slot)
      runs[runs.length - 1] = { slot, ticks: last.ticks + 1 };
    else runs.push({ slot, ticks: 1 });
  }
  return runs;
};
