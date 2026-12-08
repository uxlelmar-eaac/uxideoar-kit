import { Logger } from '@nestjs/common';
import type { ImageOrientation } from '../../ai/domain/image-generation';
import type { RenderJob } from '../domain/render-job.type';
import {
  fallbackRenderTemplate,
  findRenderTemplate,
} from '../domain/render-template';
import type { RenderScene } from '../domain/render-storyboard';
import type { SceneAnimation } from '../domain/scene-animation';
import {
  engineChainFor,
  sceneKindOf,
  sceneNarrationStarts,
  sceneSpecOf,
  type ClipTraits,
  type SceneClipEngine,
  type SceneClipEngineId,
  type SceneClipResult,
  type SceneClipTarget,
} from '../domain/scene-clip-engine';
import {
  KINDS_WITH_DRAWN_TEXT,
  KINDS_WITH_LIP_SYNC,
  type AvatarSpec,
} from '../domain/scene-kind';
import { visualStyleOrNull } from '../domain/visual-style';
import { COVER_HOLD_SECONDS } from '../infrastructure/cover-card';
import { distributeSceneSeconds } from '../infrastructure/ffmpeg-timing';
import {
  ANIMATED_FADE_SECONDS,
  SCENE_FADE_SECONDS,
} from '../infrastructure/ffmpeg-scene-join';
import {
  unanimated,
  type AnimatedScenes,
  type AnimationProgress,
} from './animated-scenes';
import type { NarrationPrepass, PreparedNarration } from './narration-prepass';

const logger = new Logger('RichSceneAnimator');

export interface RichAnimationRequest {
  readonly job: RenderJob;
  readonly ownerId: number;
  readonly scenes: readonly RenderScene[];
  readonly animation: SceneAnimation;
  readonly narration: PreparedNarration | null;
  /** Seconds each scene holds when there is no narration (the engine's text estimate). */
  readonly estimatedSeconds: readonly number[];
  readonly orientation: ImageOrientation;
  readonly imageIds: (ids: readonly number[]) => Promise<Set<number>>;
  readonly signal?: AbortSignal;
  readonly onProgress?: AnimationProgress;
}

/** The crossfade the engine will use, so the voice slices start where the scenes appear. */
export const crossfadeSeconds = (
  allSceneSeconds: readonly number[],
): number => {
  if (
    allSceneSeconds.length < 2 ||
    allSceneSeconds.some(value => value <= SCENE_FADE_SECONDS)
  )
    return 0;
  return Math.min(
    ANIMATED_FADE_SECONDS,
    ...allSceneSeconds.map(value => value / 2),
  );
};

/**
 * Draws every scene with the engine chain of its kind. Engines run in rounds:
 * each scene asks its next candidate, the scenes an engine could not draw
 * move on, and whatever is left ends on `local` (the still, moved by FFmpeg).
 */
export class RichSceneAnimator {
  constructor(
    private readonly engines: ReadonlyMap<SceneClipEngineId, SceneClipEngine>,
    private readonly prepass: NarrationPrepass | null,
  ) {}

  async animate(request: RichAnimationRequest): Promise<AnimatedScenes> {
    const { job, ownerId, scenes, animation, narration } = request;
    const seconds =
      narration?.sceneSeconds?.length === scenes.length
        ? [...narration.sceneSeconds]
        : narration
          ? distributeSceneSeconds(
              scenes,
              Math.max(1, Math.ceil(narration.durationSeconds)),
            )
          : [...request.estimatedSeconds];
    const portraitIds = scenes.flatMap(scene => {
      const portrait =
        scene.kind === 'avatar'
          ? (scene.spec as AvatarSpec | undefined)?.portraitAssetId
          : undefined;
      return portrait === undefined ? [] : [portrait];
    });
    const stillIds = scenes.flatMap(scene =>
      scene.backgroundId === null ? [] : [scene.backgroundId],
    );
    const images = await request.imageIds([...stillIds, ...portraitIds]);
    const starts = sceneNarrationStarts(
      COVER_HOLD_SECONDS,
      seconds,
      crossfadeSeconds([COVER_HOLD_SECONDS, ...seconds]),
    );

    const targets: SceneClipTarget[] = [];
    for (const [index, scene] of scenes.entries()) {
      const kind = sceneKindOf(scene);
      const spec = sceneSpecOf(scene);
      const still =
        scene.backgroundId !== null && images.has(scene.backgroundId)
          ? scene.backgroundId
          : null;
      const portrait =
        kind === 'avatar' ? (spec as AvatarSpec).portraitAssetId : undefined;
      const stillAssetId =
        portrait !== undefined && images.has(portrait) ? portrait : still;
      const voice =
        narration && this.prepass && KINDS_WITH_LIP_SYNC.has(kind)
          ? {
              wavPath: await this.prepass.slice(
                job,
                narration,
                index,
                starts[index],
                seconds[index],
              ),
              seconds: seconds[index],
            }
          : null;
      targets.push({
        index,
        scene,
        kind,
        spec,
        seconds: seconds[index],
        stillAssetId,
        narration: voice,
      });
    }

    const availability = new Map<SceneClipEngineId, boolean>();
    const isUp = async (id: SceneClipEngineId): Promise<boolean> => {
      if (!availability.has(id)) {
        const engine = this.engines.get(id);
        availability.set(
          id,
          engine ? await engine.isAvailable(ownerId).catch(() => false) : false,
        );
      }
      return availability.get(id)!;
    };
    const candidates = new Map<number, SceneClipEngineId[]>();
    for (const target of targets) {
      const chain: SceneClipEngineId[] = [];
      for (const id of engineChainFor(target.kind, animation.mode)) {
        if (id !== 'local' && (await isUp(id))) chain.push(id);
      }
      if (chain.length > 0) candidates.set(target.index, chain);
    }
    if (candidates.size === 0) return unanimated(scenes);

    const total = candidates.size;
    let done = 0;
    let failed = 0;
    const resolved = new Map<number, SceneClipResult>();
    const template =
      findRenderTemplate(job.source.templateId) ?? fallbackRenderTemplate();
    await request.onProgress?.(0, total);
    while (candidates.size > 0) {
      const round = new Map<SceneClipEngineId, SceneClipTarget[]>();
      for (const [index, chain] of candidates) {
        const target = targets[index];
        while (
          chain.length > 0 &&
          !this.engines.get(chain[0])!.canRender(target)
        )
          chain.shift();
        if (chain.length === 0) {
          candidates.delete(index);
          continue;
        }
        round.set(chain[0], [...(round.get(chain[0]) ?? []), target]);
      }
      await Promise.all(
        [...round.entries()].map(async ([id, group]) => {
          const results = await this.engines.get(id)!.renderBatch(group, {
            ownerId,
            jobId: job.id,
            frame: template.frame,
            orientation: request.orientation,
            visualStyleId:
              visualStyleOrNull(job.source.visualStyleId)?.id ?? null,
            intensity: animation.intensity,
            providerId: animation.providerId,
            sceneCount: scenes.length,
            signal: request.signal,
            onTargetDone: async () => {
              done = Math.min(total, done + 1);
              await request.onProgress?.(done, total);
            },
          });
          for (const target of group) {
            const result = results.get(target.index);
            if (result && result.clips.length > 0) {
              resolved.set(target.index, result);
              candidates.delete(target.index);
            } else {
              failed += 1;
              candidates.get(target.index)?.shift();
              logger.warn(
                `Render ${job.id}: ${id} left scene ${target.index + 1} to the next engine`,
              );
            }
          }
        }),
      );
    }
    return assembleAnimatedScenes(scenes, resolved, failed);
  }
}

/** Scenes painted with their first clip, plus the lengths, chains and traits the engine needs. */
export const assembleAnimatedScenes = (
  scenes: readonly RenderScene[],
  resolved: ReadonlyMap<number, SceneClipResult>,
  failed: number,
): AnimatedScenes => {
  const clipSeconds = new Map<number, number>();
  const clipChains = new Map<number, readonly number[]>();
  const clipTraits = new Map<number, ClipTraits>();
  for (const result of resolved.values()) {
    for (const clip of result.clips) {
      clipSeconds.set(clip.assetId, clip.seconds);
      clipTraits.set(clip.assetId, {
        isDesigned: result.isDesigned,
        framesPerSecond: result.framesPerSecond,
      });
    }
    const first = result.clips[0].assetId;
    const known = clipChains.get(first);
    if (!known || known.length < result.clips.length)
      clipChains.set(
        first,
        result.clips.map(clip => clip.assetId),
      );
  }
  return {
    scenes: scenes.map((scene, index) => {
      const result = resolved.get(index);
      if (!result) return scene;
      // The clip already draws the headline or labels; a burned caption would repeat it on top.
      const drawsText =
        result.isDesigned &&
        scene.kind !== undefined &&
        KINDS_WITH_DRAWN_TEXT.has(scene.kind);
      return {
        ...scene,
        backgroundId: result.clips[0].assetId,
        ...(drawsText && scene.textPosition === undefined
          ? { textPosition: 'hidden' as const }
          : {}),
      };
    }),
    clipSeconds,
    clipChains,
    clipTraits,
    animated: resolved.size,
    failed,
  };
};
