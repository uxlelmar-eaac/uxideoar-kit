import { join } from 'node:path';
import type { RenderScene, SceneMotion } from '../domain/render-storyboard';
import type { AnimationIntensity } from '../domain/scene-animation';

export const FRAMES_PER_SECOND = 30;

/** Zoom used by pans, so the frame has room to travel sideways. */
const PAN_ZOOM = 1.08;
/** Travel of `drift`, `pushPan` and `handheld` when the render is not animated. */
const DEFAULT_AMPLITUDE = 0.06;
const RICH_MOTIONS: ReadonlySet<SceneMotion> = new Set<SceneMotion>(['drift', 'pushPan', 'handheld']);

/** Share of the move that stays linear, so the camera is still travelling when the scene crossfades. */
const EASE_CARRY = 0.35;

/**
 * Eased camera move: soft start and end, instead of the constant push of the
 * classic moves. A pure `(1-cos(PI*p))/2` stops dead at each end and every
 * scene reads as a separate photo; mixing in a linear share keeps momentum
 * through the crossfade. `amplitude` is the zoom travel.
 */
const easedMotion = (
  motion: SceneMotion,
  width: number,
  height: number,
  frames: number,
  amplitude: number,
): string => {
  const progress = `min(on/${frames}\\,1)`;
  const ease = `(${EASE_CARRY}*${progress}+${1 - EASE_CARRY}*(1-cos(PI*${progress}))/2)`;
  const centreX = "x='(iw-iw/zoom)/2'";
  const centreY = "y='(ih-ih/zoom)/2'";
  const tail = `d=1:s=${width}x${height}:fps=${FRAMES_PER_SECOND}`;
  const pan = Math.max(PAN_ZOOM - 1, amplitude);
  switch (motion) {
    case 'zoomOut':
      return `zoompan=z='1+${amplitude}-${amplitude}*${ease}':${centreX}:${centreY}:${tail}`;
    case 'panLeft':
      return `zoompan=z='${1 + pan}':x='(iw-iw/zoom)*(1-${ease})':${centreY}:${tail}`;
    case 'panRight':
      return `zoompan=z='${1 + pan}':x='(iw-iw/zoom)*${ease}':${centreY}:${tail}`;
    case 'drift':
      return (
        `zoompan=z='1+${amplitude}*${ease}':x='(iw-iw/zoom)*(0.25+0.5*${ease})'` +
        `:y='(ih-ih/zoom)*(0.65-0.3*${ease})':${tail}`
      );
    case 'pushPan':
      return `zoompan=z='1.04+${amplitude}*${ease}':x='(iw-iw/zoom)*(0.15+0.7*${ease})':${centreY}:${tail}`;
    case 'handheld':
      return (
        `zoompan=z='${(1.05 + amplitude / 4).toFixed(3)}':x='(iw-iw/zoom)*(0.5+0.35*sin(on/19))'` +
        `:y='(ih-ih/zoom)*(0.5+0.35*sin(on/27+1.3))':${tail}`
      );
    default:
      return `zoompan=z='1+${amplitude}*${ease}':${centreX}:${centreY}:${tail}`;
  }
};

/**
 * How clips reach the output frame rate. Providers deliver about 24 fps;
 * `fps=30` repeats frames and the motion stutters, `minterpolate` builds the
 * missing ones. `mci` (motion compensated) is the smoothest and the slowest;
 * `blend` cross-mixes neighbours; `off` keeps the plain frame repeat.
 */
export const MOTION_INTERPOLATIONS = ['mci', 'blend', 'off'] as const;
export type MotionInterpolation = (typeof MOTION_INTERPOLATIONS)[number];

export const motionInterpolation = (
  raw: string | undefined = process.env.RENDER_MOTION_INTERPOLATION,
): MotionInterpolation => {
  const value = raw?.trim().toLowerCase();
  return (MOTION_INTERPOLATIONS as readonly string[]).includes(value ?? '') ? (value as MotionInterpolation) : 'mci';
};

export const frameRateFilter = (mode: MotionInterpolation): string => {
  if (mode === 'off') return `fps=${FRAMES_PER_SECOND}`;
  if (mode === 'blend') return `minterpolate=fps=${FRAMES_PER_SECOND}:mi_mode=blend`;
  return `minterpolate=fps=${FRAMES_PER_SECOND}:mi_mode=mci:mc_mode=aobmc`;
};

/**
 * How the AI shots of a scene cover it. `trim` cuts what is left over;
 * `slow` stretches them a little; `hold` plays them and then keeps moving on
 * their last frame, so the take never jumps back to its start.
 */
export type ClipFit =
  | { readonly kind: 'trim' }
  | { readonly kind: 'slow'; readonly factor: number }
  | { readonly kind: 'hold'; readonly seconds: number };

/** Past this stretch a slowed clip looks like slow motion; the last frame holds instead. */
export const MAX_CLIP_SLOWDOWN = 1.5;

export const clipFitFor = (sceneSeconds: number, clipSeconds: number): ClipFit => {
  if (clipSeconds <= 0 || sceneSeconds <= clipSeconds) return { kind: 'trim' };
  const factor = sceneSeconds / clipSeconds;
  if (factor <= MAX_CLIP_SLOWDOWN) return { kind: 'slow', factor: Number(factor.toFixed(3)) };
  return { kind: 'hold', seconds: Number((sceneSeconds - clipSeconds).toFixed(3)) };
};

export interface ClipShot {
  readonly path: string;
  readonly seconds: number;
  /** Known frame rate; from the output rate up the shot is not interpolated. */
  readonly framesPerSecond?: number | null;
}

/** The AI shots of one scene, in order, and how they cover it. */
export interface ClipPlan {
  readonly shots: readonly ClipShot[];
  readonly fit: ClipFit;
  /** For `hold`: the last frame of the last shot, made beforehand. */
  readonly holdFrame: string | null;
  /** Drawn by an engine with its own design: no visual style treatment on top. */
  readonly isDesigned?: boolean;
}

/** The interpolation a shot needs: none when it already plays at the output rate. */
export const shotInterpolation = (shot: ClipShot, configured: MotionInterpolation): MotionInterpolation =>
  (shot.framesPerSecond ?? 0) >= FRAMES_PER_SECOND ? 'off' : configured;

/** Writes the last frame of a clip as a PNG; `-update 1` keeps overwriting it until the end. */
export const buildLastFrameArgs = (inputPath: string, outputPath: string): string[] => [
  '-y',
  '-sseof',
  '-0.5',
  '-i',
  inputPath,
  '-an',
  '-update',
  '1',
  outputPath,
];

/**
 * One shot brought to the output: slowed when the fit says so, filled to the
 * output rate, then cropped to the frame. Interpolating before scaling keeps
 * the motion search on the provider's 720p, not on the output size.
 */
export const clipShotFilter = (
  fit: ClipFit,
  width: number,
  height: number,
  interpolation: MotionInterpolation = motionInterpolation(),
): string => {
  const slow = fit.kind === 'slow' ? `setpts=${fit.factor}*(PTS-STARTPTS),` : '';
  return (
    `${slow}${frameRateFilter(interpolation)},` +
    `scale=${width}:${height}:force_original_aspect_ratio=increase,` +
    `crop=${width}:${height},setsar=1,format=yuv420p`
  );
};

/**
 * Holds a scene at exactly `seconds`, so the crossfades line up. `setpts`
 * drops the declared frame rate and `xfade` refuses inputs without one,
 * hence the closing `fps`.
 */
export const holdSceneFilter = (seconds: number): string =>
  `tpad=stop_mode=clone:stop_duration=${seconds},trim=duration=${seconds},setpts=PTS-STARTPTS,` +
  `fps=${FRAMES_PER_SECOND}`;

/** Breathing vignette, plus film grain from `media` up. */
export const atmosphereFilter = (intensity: AnimationIntensity): string => {
  const vignette = "vignette=angle='PI/5+0.04*sin(2*PI*t/5)':eval=frame";
  if (intensity === 'suave') return vignette;
  return `${vignette},noise=alls=${intensity === 'alta' ? 10 : 6}:allf=t`;
};

/**
 * Camera move over one scene. Commas in the expressions are escaped for
 * filter_complex. Every input already carries one frame per output frame
 * (`-loop 1 -t` or a timed `color` source), so `d=1`: zoompan emits `d`
 * frames per input frame, and `d=<scene frames>` turned a 10 s scene into
 * 50 minutes of video. `auto` keeps the look: a push-in, or still on `fijo`.
 * With `amplitude` (animated renders) every move is eased; the richer moves
 * (`drift`, `pushPan`, `handheld`) are always eased.
 */
export const cameraMotion = (
  motion: SceneMotion | undefined,
  look: string,
  width: number,
  height: number,
  seconds: number,
  amplitude: number | null = null,
): string => {
  const resolved = motion === undefined || motion === 'auto' ? (look === 'fijo' ? 'fijo' : 'zoomIn') : motion;
  if (resolved === 'fijo') {
    return `scale=${width}:${height},setsar=1`;
  }
  const frames = Math.max(1, Math.round(seconds * FRAMES_PER_SECOND));
  if (amplitude !== null || RICH_MOTIONS.has(resolved)) {
    return easedMotion(resolved, width, height, frames, amplitude ?? DEFAULT_AMPLITUDE);
  }
  const centreY = "y='ih/2-(ih/zoom/2)'";
  const tail = `d=1:s=${width}x${height}:fps=${FRAMES_PER_SECOND}`;
  switch (resolved) {
    case 'zoomOut':
      return `zoompan=z='max(1.06-0.0008*on\\,1)':x='iw/2-(iw/zoom/2)':${centreY}:${tail}`;
    case 'panLeft':
      return `zoompan=z='${PAN_ZOOM}':x='(iw-iw/zoom)*max(0\\,1-on/${frames})':${centreY}:${tail}`;
    case 'panRight':
      return `zoompan=z='${PAN_ZOOM}':x='(iw-iw/zoom)*min(1\\,on/${frames})':${centreY}:${tail}`;
    default:
      return `zoompan=z='min(1+0.0008*on\\,1.06)':x='iw/2-(iw/zoom/2)':${centreY}:${tail}`;
  }
};

/** Scene backgrounds on disk, and what the engine needs to plan the AI clips of a render. */
export interface ClipLookup {
  pathFor(assetId: number): string | null;
  /** Length of an AI clip made from a scene still; null for anything else. */
  clipSecondsFor?(assetId: number): number | null;
  /** Every AI clip of the chain a scene starts with, in order; null when the clip stands alone. */
  clipChainFor?(assetId: number): readonly number[] | null;
  /** How an engine clip plays (designed, frame rate); null for anything else. */
  clipTraitsFor?(assetId: number): { readonly isDesigned: boolean; readonly framesPerSecond: number | null } | null;
}

/**
 * The AI shots of each scene and how they cover it. A chain stops at the
 * first clip that is gone from the library. When the shots fall well short
 * of the scene, their last frame is extracted once, to keep moving on it.
 */
export const planSceneClips = async (
  scenes: readonly RenderScene[],
  sceneSeconds: readonly number[],
  backgrounds: ClipLookup | undefined,
  jobDirectory: string,
  run: (command: string, args: readonly string[]) => Promise<unknown>,
): Promise<(ClipPlan | null)[]> => {
  const lastFrames = new Map<number, string>();
  const plans: (ClipPlan | null)[] = [];
  for (const [index, scene] of scenes.entries()) {
    const firstId = scene.backgroundId;
    const firstSeconds = firstId === null ? null : (backgrounds?.clipSecondsFor?.(firstId) ?? null);
    if (firstId === null || firstSeconds === null || !backgrounds) {
      plans.push(null);
      continue;
    }
    const chain = backgrounds.clipChainFor?.(firstId) ?? [firstId];
    const shots: (ClipShot & { readonly assetId: number })[] = [];
    for (const assetId of chain) {
      const path = backgrounds.pathFor(assetId);
      const seconds = backgrounds.clipSecondsFor?.(assetId) ?? null;
      if (path === null || seconds === null) break;
      shots.push({ assetId, path, seconds });
    }
    if (shots.length === 0) {
      plans.push(null);
      continue;
    }
    const total = shots.reduce((sum, shot) => sum + shot.seconds, 0);
    const fit = clipFitFor(sceneSeconds[index], total);
    let holdFrame: string | null = null;
    if (fit.kind === 'hold') {
      const last = shots[shots.length - 1];
      holdFrame = lastFrames.get(last.assetId) ?? null;
      if (holdFrame === null) {
        holdFrame = join(jobDirectory, `clip-${last.assetId}-last.png`);
        await run('ffmpeg', buildLastFrameArgs(last.path, holdFrame));
        lastFrames.set(last.assetId, holdFrame);
      }
    }
    const isDesigned = backgrounds.clipTraitsFor?.(firstId)?.isDesigned === true;
    plans.push({
      shots: shots.map(({ assetId, path, seconds }) => {
        const framesPerSecond = backgrounds.clipTraitsFor?.(assetId)?.framesPerSecond ?? null;
        return framesPerSecond === null ? { path, seconds } : { path, seconds, framesPerSecond };
      }),
      fit,
      holdFrame,
      ...(isDesigned ? { isDesigned } : {}),
    });
  }
  return plans;
};
