/**
 * Port of the engines that turn one scene into a real animated clip before
 * FFmpeg composes the video (ADR-003). Each kind has a chain of engines: the
 * first available one that delivers wins, and the chain always ends in
 * `local`, which keeps the still and lets FFmpeg move the camera. An engine
 * failing never fails the render.
 */
import type { ImageOrientation } from '../../ai/domain/image-generation';
import type { RenderScene } from './render-storyboard';
import type { AnimationIntensity, AnimationMode, AnimationProviderId } from './scene-animation';
import { parseSceneSpec, type SceneKind, type SceneSpec } from './scene-kind';
import type { VisualStyleId } from './visual-style';

export const SCENE_CLIP_ENGINE_IDS = ['motion', 'manim', 'gpu-video', 'gpu-avatar', 'ai-clip', 'local'] as const;
export type SceneClipEngineId = (typeof SCENE_CLIP_ENGINE_IDS)[number];

/**
 * Engines tried for each kind, in order. Free engines come first; the AI clip
 * of the user's key is only tried where the kind needs a generated picture.
 */
const ENGINE_CHAINS: Record<SceneKind, readonly SceneClipEngineId[]> = {
  still: ['ai-clip', 'local'],
  'motion-graphics': ['motion', 'local'],
  whiteboard: ['motion', 'local'],
  cartoon: ['motion', 'local'],
  diagram: ['manim', 'motion', 'local'],
  'ai-video': ['gpu-video', 'ai-clip', 'local'],
  avatar: ['gpu-avatar', 'motion', 'local'],
};

/**
 * The chain of one scene. `local` mode keeps the user's key out: the AI clip
 * engine is dropped there, the open engines stay.
 */
export const engineChainFor = (kind: SceneKind, mode: AnimationMode): readonly SceneClipEngineId[] => {
  const chain = ENGINE_CHAINS[kind];
  return mode === 'local' ? chain.filter((id) => id !== 'ai-clip') : chain;
};

/** A scene without a kind is a still. */
export const sceneKindOf = (scene: Pick<RenderScene, 'kind'>): SceneKind => scene.kind ?? 'still';

export const sceneSpecOf = (scene: Pick<RenderScene, 'kind' | 'spec'>): SceneSpec =>
  scene.spec ?? parseSceneSpec(sceneKindOf(scene), {});

/** True when the job draws at least one scene with an engine other than the still's. */
export const hasEngineScenes = (scenes: readonly Pick<RenderScene, 'kind'>[] | null): boolean =>
  (scenes ?? []).some((scene) => sceneKindOf(scene) !== 'still');

/** Narration of one scene, cut from the job narration at the scene's place on the clock. */
export interface SceneNarrationSlice {
  readonly wavPath: string;
  readonly seconds: number;
}

/** One scene an engine is asked to draw. */
export interface SceneClipTarget {
  readonly index: number;
  readonly scene: RenderScene;
  readonly kind: SceneKind;
  readonly spec: SceneSpec;
  /** Exact length the scene holds in the video. */
  readonly seconds: number;
  /** The scene still when it is an image of the owner's library. */
  readonly stillAssetId: number | null;
  readonly narration: SceneNarrationSlice | null;
}

export interface SceneClipBatchContext {
  readonly ownerId: number;
  readonly jobId: string;
  readonly frame: { readonly width: number; readonly height: number };
  readonly orientation: ImageOrientation;
  readonly visualStyleId: VisualStyleId | null;
  readonly intensity: AnimationIntensity;
  readonly providerId: AnimationProviderId | null;
  readonly sceneCount: number;
  readonly signal?: AbortSignal;
  /** Called once per finished target; it may throw to stop the render (cancel). */
  readonly onTargetDone: () => Promise<void>;
}

export interface SceneClip {
  readonly assetId: number;
  readonly seconds: number;
}

/** What an engine made of one scene: one clip, or a chain of shots that continue each other. */
export interface SceneClipResult {
  readonly clips: readonly SceneClip[];
  /** Drawn with its own design (palette, text): the render adds no visual style treatment. */
  readonly isDesigned: boolean;
  /** Null when unknown; from 30 up the render does not interpolate. */
  readonly framesPerSecond: number | null;
}

export interface SceneClipEngine {
  readonly id: SceneClipEngineId;
  /** Configured and reachable for this owner right now. */
  isAvailable(ownerId: number): Promise<boolean>;
  /** Whether it can draw this target at all (an AI clip needs a still, for instance). */
  canRender(target: SceneClipTarget): boolean;
  /** Draws what it can; a target missing from the map falls to the next engine. */
  renderBatch(targets: readonly SceneClipTarget[], context: SceneClipBatchContext): Promise<ReadonlyMap<number, SceneClipResult>>;
}

/** How an engine's clips play in the render, per clip asset. */
export interface ClipTraits {
  readonly isDesigned: boolean;
  readonly framesPerSecond: number | null;
}

/**
 * Where each body scene starts on the narration clock. The cover card plays
 * first and every crossfade overlaps two scenes, so scene `i` is on screen
 * from `cover + sum(previous) - i * fade` (never before 0).
 */
export const sceneNarrationStarts = (
  coverSeconds: number,
  bodySeconds: readonly number[],
  fadeSeconds: number,
): number[] => {
  const starts: number[] = [];
  let elapsed = coverSeconds;
  bodySeconds.forEach((seconds, index) => {
    starts.push(Math.max(0, Number((elapsed - (index + 1) * fadeSeconds).toFixed(3))));
    elapsed += seconds;
  });
  return starts;
};
