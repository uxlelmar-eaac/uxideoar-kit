/**
 * How a video animates the still of each scene when it renders.
 *
 * - `none`: the still with the look's camera move, exactly as before.
 * - `local`: richer FFmpeg moves with easing and a light atmosphere; free.
 * - `ai`: each still becomes a short clip with the user's video key (image to
 *   video); a scene whose clip fails falls back to `local`.
 * - `rich`: each scene is drawn by the engine of its kind (motion graphics,
 *   cartoon, whiteboard, diagram, AI video, avatar); stills behave as `ai`.
 *
 * Under `local` and `ai` a scene that carries a kind is still drawn by its
 * engine: the kind is what the user asked for. Only `none` ignores kinds.
 */
import { z } from 'zod';
import type { RenderScene, SceneMotion } from './render-storyboard';

export const ANIMATION_MODES = ['none', 'local', 'ai', 'rich'] as const;
export type AnimationMode = (typeof ANIMATION_MODES)[number];

export const ANIMATION_INTENSITIES = ['suave', 'media', 'alta'] as const;
export type AnimationIntensity = (typeof ANIMATION_INTENSITIES)[number];

/** Mirrors `ai/domain/video-generation.ts`; the render domain stays free of the AI module. */
export const ANIMATION_PROVIDER_IDS = ['grok', 'gemini', 'open-gpu'] as const;
export type AnimationProviderId = (typeof ANIMATION_PROVIDER_IDS)[number];

export interface SceneAnimation {
  readonly mode: AnimationMode;
  /** Preferred clip provider; null takes the first one connected. */
  readonly providerId: AnimationProviderId | null;
  readonly intensity: AnimationIntensity;
}

/** AI shots per render unless `VIDEO_AI_MAX_CLIPS` says otherwise. */
export const DEFAULT_MAX_AI_CLIPS = 12;

export const maxAiClips = (raw: string | undefined = process.env.VIDEO_AI_MAX_CLIPS): number => {
  if (!raw?.trim()) return DEFAULT_MAX_AI_CLIPS;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_MAX_AI_CLIPS;
};

/** Mirrors the clip lengths of `ai/domain/video-generation.ts`. */
export const SHOT_MIN_SECONDS = 4;
export const SHOT_MAX_SECONDS = 10;

/**
 * Whole-second shots that cover a scene, at most `maxShots` of them. A long
 * scene becomes several even shots (18 s is 9 + 9) rather than one clip
 * slowed down or played back and forth. With fewer shots allowed than the
 * scene needs, each one is as long as a clip can be.
 */
export const planShots = (sceneSeconds: number, maxShots = Number.POSITIVE_INFINITY): number[] => {
  if (maxShots < 1) return [];
  const count = Math.min(Math.max(1, Math.ceil(sceneSeconds / SHOT_MAX_SECONDS)), maxShots);
  const each = Math.min(SHOT_MAX_SECONDS, Math.max(SHOT_MIN_SECONDS, Math.ceil(sceneSeconds / count)));
  return Array.from({ length: count }, () => each);
};

/**
 * Shares the clip budget among scenes: one shot per scene first, in order,
 * so as many scenes as possible move; what is left buys the continuation
 * shots of the long scenes, again in order.
 */
export const allocateShots = (sceneSeconds: readonly number[], budget: number): number[][] => {
  const wanted = sceneSeconds.map((seconds) => planShots(seconds).length);
  const counts = sceneSeconds.map(() => 0);
  let left = Math.max(0, budget);
  for (let index = 0; index < counts.length && left > 0; index += 1) {
    counts[index] = 1;
    left -= 1;
  }
  for (let index = 0; index < counts.length && left > 0; index += 1) {
    if (counts[index] === 0) continue;
    const extra = Math.min(wanted[index] - counts[index], left);
    counts[index] += extra;
    left -= extra;
  }
  return sceneSeconds.map((seconds, index) => planShots(seconds, counts[index]));
};

const animationSchema = z.object({
  mode: z.enum(ANIMATION_MODES).default('none'),
  providerId: z.enum(ANIMATION_PROVIDER_IDS).nullable().default(null),
  intensity: z.enum(ANIMATION_INTENSITIES).default('media'),
});

export class SceneAnimationRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SceneAnimationRuleError';
  }
}

export const assertAnimation = (value: unknown): SceneAnimation => {
  const parsed = animationSchema.safeParse(value ?? {});
  if (!parsed.success) {
    throw new SceneAnimationRuleError('INVALID_ANIMATION', 'La animación de escenas no tiene la forma esperada.');
  }
  return parsed.data;
};

/** Stored column read back; anything malformed reads as "not set". */
export const parseAnimation = (value: unknown): SceneAnimation | null => {
  if (value === null || value === undefined) return null;
  const parsed = animationSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/**
 * What a video that never chose an animation gets: AI clips when the owner
 * has a video provider connected, free local motion otherwise. A video never
 * renders as a plain still by default.
 */
export const defaultAnimation = (connectedProviders: readonly string[]): SceneAnimation => {
  const provider = ANIMATION_PROVIDER_IDS.find((id) => connectedProviders.includes(id)) ?? null;
  return { mode: provider === null ? 'local' : 'ai', providerId: null, intensity: 'media' };
};

/** True when the render should move the picture more than the classic push-in. */
export const isAnimated = (animation: SceneAnimation | null | undefined): animation is SceneAnimation =>
  animation !== null && animation !== undefined && animation.mode !== 'none';

/** Zoom travel of the eased moves. */
export const MOTION_AMPLITUDE: Record<AnimationIntensity, number> = {
  suave: 0.06,
  media: 0.12,
  alta: 0.2,
};

/**
 * Scenes left on `auto` take these in turn. Each move follows the one before
 * it (forward, then sideways right, then back out and left), so across a
 * crossfade the camera keeps travelling instead of turning around.
 */
const FLOW_CYCLE: readonly SceneMotion[] = ['zoomIn', 'pushPan', 'drift', 'panRight', 'zoomOut', 'panLeft'];
const FLOW_CYCLE_HIGH: readonly SceneMotion[] = ['zoomIn', 'pushPan', 'drift', 'panRight', 'handheld', 'zoomOut', 'panLeft'];

/** Sideways travel and zoom travel of each move: -1, 0 or 1. */
const MOTION_VECTOR: Record<SceneMotion, { readonly x: number; readonly z: number }> = {
  auto: { x: 0, z: 1 },
  zoomIn: { x: 0, z: 1 },
  zoomOut: { x: 0, z: -1 },
  panLeft: { x: -1, z: 0 },
  panRight: { x: 1, z: 0 },
  fijo: { x: 0, z: 0 },
  drift: { x: 1, z: 1 },
  pushPan: { x: 1, z: 1 },
  handheld: { x: 0, z: 0 },
};

/** True when `next` travels against `previous` on either axis. */
export const motionsOppose = (previous: SceneMotion, next: SceneMotion): boolean => {
  const a = MOTION_VECTOR[previous];
  const b = MOTION_VECTOR[next];
  return a.x * b.x < 0 || a.z * b.z < 0;
};

/**
 * The move of every scene under an animated mode. Explicit moves are kept;
 * an `auto` scene takes its turn in the cycle unless that would reverse the
 * previous scene's travel, then the next move in the cycle that does not.
 */
export const continuousMotions = (
  motions: readonly (SceneMotion | undefined)[],
  intensity: AnimationIntensity,
): SceneMotion[] => {
  const cycle = intensity === 'alta' ? FLOW_CYCLE_HIGH : FLOW_CYCLE;
  const resolved: SceneMotion[] = [];
  motions.forEach((motion, index) => {
    if (motion !== undefined && motion !== 'auto') {
      resolved.push(motion);
      return;
    }
    const previous = resolved[index - 1];
    let pick = cycle[index % cycle.length];
    for (let step = 1; previous !== undefined && (motionsOppose(previous, pick) || pick === previous) && step < cycle.length; step += 1) {
      pick = cycle[(index + step) % cycle.length];
    }
    resolved.push(pick);
  });
  return resolved;
};

const CAMERA_HINT: Record<SceneMotion, string> = {
  auto: 'slow cinematic camera push-in',
  zoomIn: 'slow dolly in towards the subject',
  zoomOut: 'slow dolly out revealing the scene',
  panLeft: 'smooth camera pan to the left',
  panRight: 'smooth camera pan to the right',
  fijo: 'locked-off static camera, only the subject and environment move',
  drift: 'gentle floating camera drift',
  pushPan: 'slow push-in while tracking sideways',
  handheld: 'subtle handheld camera sway',
};

const ENERGY: Record<AnimationIntensity, string> = {
  suave: 'Subtle, calm motion.',
  media: 'Natural, lively motion.',
  alta: 'Dynamic, energetic motion with clear subject movement.',
};

type PromptScene = Pick<RenderScene, 'text' | 'imagePrompt' | 'motion' | 'action'>;

/** Where a shot sits in the video, so consecutive clips read as one sequence. */
export interface ShotContext {
  /** The scene before this one; null for the first scene. */
  readonly previous?: Pick<RenderScene, 'text' | 'imagePrompt' | 'action'> | null;
  /** True when the image is the last frame of the shot before, in the same scene. */
  readonly continuation?: boolean;
  /** Motion language of the visual style (`VisualStyle.clipMotionStyle`). */
  readonly motionStyle?: string | null;
}

const oneLine = (value: string, max: number): string => value.replace(/\s+/g, ' ').trim().slice(0, max);

const subjectOf = (scene: Pick<RenderScene, 'text' | 'imagePrompt'>): string =>
  scene.imagePrompt?.trim() || scene.text;

/**
 * What the clip model is asked: animate this still, keep it as the first
 * frame, never draw text (the render burns the subtitles). The scene's
 * action says what moves; the context ties the shot to the one before it.
 */
export const sceneMotionPrompt = (
  scene: PromptScene,
  intensity: AnimationIntensity,
  context: ShotContext = {},
): string => {
  const subject = oneLine(subjectOf(scene), 600);
  const camera = CAMERA_HINT[scene.motion ?? 'auto'];
  const action = scene.action?.trim() ? `Action: ${oneLine(scene.action, 300)}.` : null;
  const motionStyle = context.motionStyle?.trim()
    ? oneLine(context.motionStyle, 300)
    : null;
  const flow = context.continuation
    ? 'This image is the last frame of the previous shot: continue the same movement, direction and speed seamlessly, with no cut, no reset and no new camera angle.'
    : context.previous
      ? `It follows a shot of ${oneLine(subjectOf(context.previous), 200)}; keep the same look so both read as one sequence.`
      : null;
  return [
    `Animate this image as a short cinematic shot: ${subject}.`,
    action,
    flow,
    `Camera: ${camera}. ${ENERGY[intensity]}`,
    motionStyle,
    'Keep the composition, style and colours of the image. No text, captions, logos or watermarks on screen.',
  ]
    .filter((part): part is string => part !== null)
    .join(' ');
};
