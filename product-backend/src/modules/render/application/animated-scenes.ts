import type { RenderScene } from '../domain/render-storyboard';
import type { ClipTraits } from '../domain/scene-clip-engine';

/** Scenes as the engine paints them, and how long each clip lasts. */
export interface AnimatedScenes {
  readonly scenes: readonly RenderScene[] | null;
  /** Clip asset id to its length in seconds; the engine fits the clips to the scene with it. */
  readonly clipSeconds: ReadonlyMap<number, number>;
  /**
   * First clip of a scene to all the clips of its chain, in order. Each one
   * starts on the last frame of the one before.
   */
  readonly clipChains: ReadonlyMap<number, readonly number[]>;
  /** How each clip plays: designed clips skip the style treatment, 30 fps clips skip interpolation. */
  readonly clipTraits: ReadonlyMap<number, ClipTraits>;
  /** Scenes with at least one clip. */
  readonly animated: number;
  /** Shots or scenes that failed; their stretch of the scene moves locally. */
  readonly failed: number;
}

/** Reports `done` of `total` shots; it may throw to stop the render (cancel). */
export type AnimationProgress = (done: number, total: number) => Promise<void>;

export const unanimated = (scenes: readonly RenderScene[] | null): AnimatedScenes => ({
  scenes,
  clipSeconds: new Map(),
  clipChains: new Map(),
  clipTraits: new Map(),
  animated: 0,
  failed: 0,
});
