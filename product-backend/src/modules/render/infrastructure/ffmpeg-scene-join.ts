import type { SceneMotion, SceneTransition } from '../domain/render-storyboard';
import { FRAMES_PER_SECOND } from './ffmpeg-scene-motion';

/** Short enough that a one-second scene still has a readable hold. */
export const SCENE_FADE_SECONDS = 0.4;

/** A cut is a one-frame cross: xfade needs a positive duration. */
const CUT_SECONDS = Number((1 / FRAMES_PER_SECOND).toFixed(3));

const XFADE_OF: Record<SceneTransition, string> = {
  fade: 'fade',
  cut: 'fade',
  slide: 'slideleft',
  wipe: 'wipeleft',
  dissolve: 'dissolve',
};

/** Moving scenes overlap longer, so the camera of one hands over to the next. */
export const ANIMATED_FADE_SECONDS = 0.7;

/**
 * The xfade for the scene that enters. A slide follows the camera: a pan to
 * the right moves the picture left. An unset transition into a push-in
 * zooms through; a transition the user chose is kept.
 */
const xfadeFor = (transition: SceneTransition | undefined, motion: SceneMotion | undefined): string => {
  if (transition === 'slide' && motion !== undefined) {
    if (motion === 'panLeft') return 'smoothright';
    if (motion === 'panRight' || motion === 'pushPan' || motion === 'drift') return 'smoothleft';
  }
  if (transition === undefined && motion === 'zoomIn') return 'zoomin';
  return XFADE_OF[transition ?? 'fade'];
};

/**
 * Joins scene videos. A single scene, or any scene shorter than the fade,
 * is a hard concat. Otherwise each pair crosses with the transition of the
 * scene that enters (`fadeSeconds`; a cut is one frame). Absent means fade.
 * `motions` are the camera moves of an animated render, which steer slides
 * and push-ins.
 */
/**
 * Seconds each scene overlaps the one before it (0 for the first, and for all
 * on a hard concat). Padding every scene by its overlap keeps the joined video
 * as long as the sum of the scenes, so captions and narration stay in step.
 */
export const crossfadeOverlaps = (
  seconds: readonly number[],
  transitions: readonly (SceneTransition | undefined)[] = [],
  fadeSeconds: number = SCENE_FADE_SECONDS,
): number[] => {
  const concat = seconds.some(value => value <= SCENE_FADE_SECONDS);
  if (seconds.length <= 1 || concat) return seconds.map(() => 0);
  const fade = Math.min(fadeSeconds, ...seconds.map(value => value / 2));
  const overlap = (index: number): number => {
    if (index === 0) return 0;
    return transitions[index] === 'cut' ? CUT_SECONDS : Number(fade.toFixed(3));
  };
  return seconds.map((_, index) => overlap(index));
};

export const joinSceneVideo = (
  seconds: readonly number[],
  transitions: readonly (SceneTransition | undefined)[] = [],
  motions: readonly (SceneMotion | undefined)[] = [],
  fadeSeconds: number = SCENE_FADE_SECONDS,
  /** True when each input was already padded by `crossfadeOverlaps`: fades then start before each boundary. */
  padded = false,
): string[] => {
  const count = seconds.length;
  if (count === 0) {
    return [];
  }
  const concat = (): string[] => {
    const inputs = seconds.map((_, index) => `[v${index}]`).join('');
    return [`${inputs}concat=n=${count}:v=1:a=0[vcat]`];
  };
  if (count === 1 || seconds.some(value => value <= SCENE_FADE_SECONDS)) {
    return concat();
  }
  // A scene must outlast both of its crossfades, or the fades would overlap.
  const fade = Math.min(fadeSeconds, ...seconds.map(value => value / 2));
  const chain: string[] = [];
  let elapsed = seconds[0];
  let previous = '[v0]';
  for (let index = 1; index < count; index += 1) {
    const transition = transitions[index];
    const duration = transition === 'cut' ? CUT_SECONDS : Number(fade.toFixed(3));
    const offset = Math.max(0, elapsed - duration).toFixed(3);
    const output = index === count - 1 ? '[vcat]' : `[vx${index}]`;
    chain.push(
      `${previous}[v${index}]xfade=transition=${xfadeFor(transition, motions[index])}:duration=${duration}:offset=${offset}${output}`,
    );
    previous = output;
    elapsed += padded ? seconds[index] : seconds[index] - duration;
  }
  return chain;
};
