import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AssetService } from '../../assets/application/asset.service';
import { VideoGenerationService } from '../../ai/application/video-generation.service';
import type { ImageOrientation } from '../../ai/domain/image-generation';
import type { RenderJob } from '../domain/render-job.type';
import { storyboardToScript, type RenderScene } from '../domain/render-storyboard';
import { fallbackRenderTemplate, findRenderTemplate } from '../domain/render-template';
import { visualStyleOrNull } from '../domain/visual-style';
import { hasEngineScenes, type ClipTraits, type SceneClipEngine, type SceneClipEngineId } from '../domain/scene-clip-engine';
import { distributeSceneSeconds, estimateDurationSeconds } from '../infrastructure/ffmpeg-timing';
import { unanimated, type AnimatedScenes, type AnimationProgress } from './animated-scenes';
import { AiClipEngine, framesPerSecondOf, type LastFrameReader } from './engines/ai-clip.engine';
import { createGpuAvatarEngine, createGpuVideoEngine, createManimEngine, createMotionEngine } from './engines/scene-clip-engines';
import { SidecarClipStore } from './engines/sidecar-clip.store';
import { NarrationPrepass, type PreparedNarration } from './narration-prepass';
import { RichSceneAnimator } from './rich-scene-animator';

export { clipPromptHash } from './engines/ai-clip.engine';
export type { LastFrameReader } from './engines/ai-clip.engine';
export type { AnimatedScenes, AnimationProgress } from './animated-scenes';

const logger = new Logger('SceneAnimator');

export const orientationOfFrame = (frame: { width: number; height: number }): ImageOrientation =>
  frame.width > frame.height ? 'landscape' : frame.width < frame.height ? 'portrait' : 'square';

/**
 * Seconds each scene will roughly last. The engine only knows the real
 * length once the narration exists; the estimate is the same one it uses
 * without narration, and a scene with a fixed length keeps it.
 */
export const estimatedSceneSeconds = (scenes: readonly RenderScene[]): number[] =>
  distributeSceneSeconds(scenes, estimateDurationSeconds(storyboardToScript({ scenes })));

/**
 * Turns the scenes of a job into clips before the engine runs.
 *
 * - `ai`: every still becomes AI shots (`AiClipEngine`), chained so a long
 *   scene plays as one continuous take.
 * - `rich`, or any scene with a kind: each scene is drawn by the engine
 *   chain of its kind (`RichSceneAnimator`), ending on the local move.
 *
 * Clips are cached in `scene_clips`; the render never fails because of the
 * animation.
 */
@Injectable()
export class SceneAnimator {
  private readonly aiClips: AiClipEngine;
  private engines: ReadonlyMap<SceneClipEngineId, SceneClipEngine>;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @Inject(VideoGenerationService) private readonly videos: VideoGenerationService | null = null,
    @Optional() @Inject(AssetService) assets: AssetService | null = null,
    @Optional() @Inject(NarrationPrepass) private readonly prepass: NarrationPrepass | null = null,
  ) {
    this.aiClips = new AiClipEngine(prisma, videos);
    const store = new SidecarClipStore(prisma, assets);
    this.engines = new Map<SceneClipEngineId, SceneClipEngine>([
      ['motion', createMotionEngine(store)],
      ['manim', createManimEngine(store)],
      ['gpu-video', createGpuVideoEngine(store)],
      ['gpu-avatar', createGpuAvatarEngine(store)],
      ['ai-clip', this.aiClips],
    ]);
  }

  configure(options: { lastFrameOf?: LastFrameReader; engines?: ReadonlyMap<SceneClipEngineId, SceneClipEngine> }): this {
    if (options.lastFrameOf) this.aiClips.configure({ lastFrameOf: options.lastFrameOf });
    if (options.engines) this.engines = new Map([...this.engines, ...options.engines]);
    return this;
  }

  /** Which engines can draw for the owner right now (sidecar health, connected keys). */
  async engineStatus(ownerId: number): Promise<Record<SceneClipEngineId, boolean>> {
    const entries = await Promise.all(
      [...this.engines.entries()].map(async ([id, engine]) => [id, await engine.isAvailable(ownerId).catch(() => false)] as const),
    );
    return { local: true, ...Object.fromEntries(entries) } as Record<SceneClipEngineId, boolean>;
  }

  /** True when the job needs the narration before its scenes are drawn (exact lengths, lip sync). */
  needsNarrationFirst(job: RenderJob): boolean {
    const mode = job.source.animation?.mode ?? 'none';
    return mode !== 'none' && (mode === 'rich' || hasEngineScenes(job.scenes));
  }

  async animate(
    job: RenderJob,
    onProgress?: AnimationProgress,
    narration: PreparedNarration | null = null,
    signal?: AbortSignal,
  ): Promise<AnimatedScenes> {
    const animation = job.source.animation ?? null;
    const scenes = job.scenes;
    if (!animation || animation.mode === 'none' || !scenes || job.ownerId === null) return unanimated(scenes);
    const ownerId = job.ownerId;
    const template = findRenderTemplate(job.source.templateId) ?? fallbackRenderTemplate();
    const orientation = orientationOfFrame(template.frame);
    if (this.needsNarrationFirst(job)) {
      return new RichSceneAnimator(this.engines, this.prepass).animate({
        job,
        ownerId,
        scenes,
        animation,
        narration,
        estimatedSeconds: estimatedSceneSeconds(scenes),
        orientation,
        imageIds: (ids) => this.aiClips.imageIds(ownerId, ids),
        signal,
        onProgress,
      });
    }
    if (animation.mode !== 'ai' || !this.videos) return unanimated(scenes);

    const providerId = await this.aiClips.pickProvider(ownerId, animation.providerId);
    if (providerId === null) {
      logger.warn(`Render ${job.id}: no video provider connected, scenes move locally`);
      return unanimated(scenes);
    }
    const ids = scenes.flatMap((scene) => (scene.backgroundId === null ? [] : [scene.backgroundId]));
    const images = await this.aiClips.imageIds(ownerId, ids);
    const seconds = estimatedSceneSeconds(scenes);
    const stills = scenes
      .map((scene, index) => ({ scene, index, seconds: seconds[index] }))
      .filter(({ scene }) => scene.backgroundId !== null && images.has(scene.backgroundId));
    if (stills.length === 0) return unanimated(scenes);

    const { chains, failed } = await this.aiClips.animateStills(ownerId, stills, {
      providerId,
      intensity: animation.intensity,
      orientation,
      previousOf: (index) => (index > 0 ? scenes[index - 1] : null),
      onShot: (done, total) => onProgress?.(done, total) ?? Promise.resolve(),
      motionStyle:
        visualStyleOrNull(job.source.visualStyleId)?.clipMotionStyle ?? null,
    });
    const clipSeconds = new Map<number, number>();
    const clipChains = new Map<number, readonly number[]>();
    const clipTraits = new Map<number, ClipTraits>();
    for (const chain of chains.values()) {
      for (const clip of chain) {
        clipSeconds.set(clip.assetId, clip.seconds);
        clipTraits.set(clip.assetId, { isDesigned: false, framesPerSecond: framesPerSecondOf(providerId) });
      }
      const known = clipChains.get(chain[0].assetId);
      if (!known || known.length < chain.length) clipChains.set(chain[0].assetId, chain.map((clip) => clip.assetId));
    }
    return {
      scenes: scenes.map((scene, index) => {
        const chain = chains.get(index);
        return chain ? { ...scene, backgroundId: chain[0].assetId } : scene;
      }),
      clipSeconds,
      clipChains,
      clipTraits,
      animated: chains.size,
      failed,
    };
  }
}
