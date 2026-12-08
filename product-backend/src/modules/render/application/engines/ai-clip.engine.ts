import { Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { PrismaService } from '../../../../common/infrastructure/database/prisma.service';
import { getObjectStorage } from '../../../../common/infrastructure/object-storage/object-storage.accessor';
import { assetObjectKey } from '../../../../common/infrastructure/object-storage/storage-keys';
import type { VideoGenerationService } from '../../../ai/application/video-generation.service';
import type { ImageOrientation } from '../../../ai/domain/image-generation';
import { videoModelFor, type VideoProviderId } from '../../../ai/domain/video-generation';
import { mapWithConcurrency } from '../../../studio/application/studio-scene-images';
import type { RenderScene } from '../../domain/render-storyboard';
import { allocateShots, maxAiClips, sceneMotionPrompt, type AnimationIntensity, type ShotContext } from '../../domain/scene-animation';
import type {
  SceneClip,
  SceneClipBatchContext,
  SceneClipEngine,
  SceneClipResult,
  SceneClipTarget,
} from '../../domain/scene-clip-engine';
import { visualStyleOrNull } from '../../domain/visual-style';
import { extractLastFrame } from '../../infrastructure/asset-backgrounds';

/** Two scenes at a time: providers rate-limit and each clip takes minutes. Shots of one scene go in order. */
const CLIP_CONCURRENCY = 2;
const MAX_ERROR_CHARS = 300;

const logger = new Logger('SceneAnimator');

/** Last frame of a clip file as PNG bytes. */
export type LastFrameReader = (clipPath: string) => Promise<Buffer>;

/**
 * Same still, provider, prompt, length and frame shape: same clip. A shot that
 * continues another also keys on that clip, whose last frame is its source.
 */
export const clipPromptHash = (prompt: string, seconds: number, afterClipId: number | null = null): string =>
  createHash('sha256')
    .update(afterClipId === null ? `${seconds}\n${prompt}` : `${seconds}\nafter:${afterClipId}\n${prompt}`)
    .digest('hex');

/** The GPU worker interpolates to 30 fps with RIFE; the cloud providers do not say. */
export const framesPerSecondOf = (providerId: VideoProviderId): number | null =>
  providerId === 'open-gpu' ? 30 : null;

export interface StillTarget {
  readonly index: number;
  readonly scene: RenderScene;
  readonly seconds: number;
}

export interface StillAnimationRun {
  readonly providerId: VideoProviderId;
  readonly intensity: AnimationIntensity;
  readonly orientation: ImageOrientation;
  /** Scene before each index, so consecutive clips read as one sequence. */
  readonly previousOf: (index: number) => RenderScene | null;
  readonly onShot: (done: number, total: number) => Promise<void>;
  /** Motion language of the video's visual style, added to every shot prompt. */
  readonly motionStyle?: string | null;
}

interface ShotRequest {
  readonly ownerId: number;
  readonly sourceAssetId: number;
  readonly prompt: string;
  readonly seconds: number;
  readonly providerId: VideoProviderId;
  readonly orientation: ImageOrientation;
  readonly after: SceneClip | null;
}

/**
 * Image to video with the providers of the owner (their keys, or the
 * deployment GPU worker). A scene becomes one or more shots; each shot after
 * the first starts on the last frame of the one before, so the scene plays
 * as one continuous take. Clips are cached per shot in `scene_clips`.
 */
export class AiClipEngine implements SceneClipEngine {
  readonly id = 'ai-clip' as const;
  private lastFrameOf: LastFrameReader = extractLastFrame;

  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideoGenerationService | null,
  ) {}

  configure(options: { lastFrameOf?: LastFrameReader }): this {
    if (options.lastFrameOf) this.lastFrameOf = options.lastFrameOf;
    return this;
  }

  async isAvailable(ownerId: number): Promise<boolean> {
    return (await this.pickProvider(ownerId, null)) !== null && maxAiClips() > 0;
  }

  canRender(target: SceneClipTarget): boolean {
    return target.stillAssetId !== null;
  }

  async renderBatch(
    targets: readonly SceneClipTarget[],
    context: SceneClipBatchContext,
  ): Promise<ReadonlyMap<number, SceneClipResult>> {
    const providerId = await this.pickProvider(context.ownerId, context.providerId);
    const results = new Map<number, SceneClipResult>();
    if (providerId === null) return results;
    const scenes = new Map(targets.map((target) => [target.index, target.scene]));
    const stills = targets.map(({ index, scene, stillAssetId, seconds }) => ({
      index,
      scene: { ...scene, backgroundId: stillAssetId },
      seconds,
    }));
    const { chains } = await this.animateStills(context.ownerId, stills, {
      providerId,
      intensity: context.intensity,
      orientation: context.orientation,
      previousOf: (index) => scenes.get(index - 1) ?? null,
      onShot: () => Promise.resolve(),
      motionStyle:
        visualStyleOrNull(context.visualStyleId)?.clipMotionStyle ?? null,
    });
    for (const target of targets) {
      const chain = chains.get(target.index);
      if (chain && chain.length > 0) {
        results.set(target.index, { clips: chain, isDesigned: false, framesPerSecond: framesPerSecondOf(providerId) });
      }
      await context.onTargetDone();
    }
    return results;
  }

  /** The preferred provider when connected, else the first one; null when there is none. */
  async pickProvider(ownerId: number, preferred: VideoProviderId | null): Promise<VideoProviderId | null> {
    if (!this.videos) return null;
    const providers = await this.videos.providers(ownerId);
    return preferred && providers.includes(preferred) ? preferred : (providers[0] ?? null);
  }

  /** Ids of the owner's image assets among `ids`: only images can be animated. */
  async imageIds(ownerId: number, ids: readonly number[]): Promise<Set<number>> {
    const rows = await this.prisma.userAsset.findMany({
      where: { userId: ownerId, id: { in: [...new Set(ids)] }, kind: 'IMAGE' },
      select: { id: true },
    });
    return new Set(rows.map((row) => row.id));
  }

  /**
   * Shares the `VIDEO_AI_MAX_CLIPS` budget among the stills and animates them,
   * two scenes at a time. A scene whose first shot fails gets no chain; a
   * chain that breaks later keeps the shots it has.
   */
  async animateStills(
    ownerId: number,
    stills: readonly StillTarget[],
    run: StillAnimationRun,
  ): Promise<{ chains: Map<number, SceneClip[]>; failed: number }> {
    const shotPlans = allocateShots(
      stills.map((still) => still.seconds),
      maxAiClips(),
    );
    const targets = stills
      .map((still, order) => ({ ...still, shots: shotPlans[order] }))
      .filter((target) => target.shots.length > 0);
    const total = targets.reduce((sum, target) => sum + target.shots.length, 0);
    const chains = new Map<number, SceneClip[]>();
    let done = 0;
    let failed = 0;
    await run.onShot(0, total);
    await mapWithConcurrency(targets, CLIP_CONCURRENCY, async ({ scene, index, shots }) => {
      const chain: SceneClip[] = [];
      for (const [shot, shotSeconds] of shots.entries()) {
        const after = chain[shot - 1] ?? null;
        if (shot > 0 && after === null) {
          // The chain broke: the remaining shots cannot continue it.
          done += 1;
          await run.onShot(done, total);
          continue;
        }
        const motionStyle = run.motionStyle ?? null;
        const context: ShotContext =
          shot === 0
            ? { previous: run.previousOf(index), motionStyle }
            : { continuation: true, motionStyle };
        const clip = await this.clipFor({
          ownerId,
          sourceAssetId: scene.backgroundId!,
          prompt: sceneMotionPrompt(scene, run.intensity, context),
          seconds: shotSeconds,
          providerId: run.providerId,
          orientation: run.orientation,
          after,
        });
        if (clip) chain.push(clip);
        else failed += 1;
        done += 1;
        await run.onShot(done, total);
      }
      if (chain.length > 0) chains.set(index, chain);
    });
    return { chains, failed };
  }

  /** Cached clip, or a new one; null when the provider (or the frame) fails. */
  private async clipFor(request: ShotRequest): Promise<SceneClip | null> {
    const { ownerId, sourceAssetId, prompt, seconds, providerId, orientation, after } = request;
    const key = {
      sourceAssetId,
      providerId,
      promptHash: clipPromptHash(prompt, seconds, after?.assetId ?? null),
      aspect: orientation,
    };
    const cached = await this.prisma.sceneClip.findUnique({
      where: { sourceAssetId_providerId_promptHash_aspect: key },
    });
    if (cached?.status === 'ready' && cached.clipAssetId !== null && cached.ownerId === ownerId) {
      const stillThere = await this.prisma.userAsset.findFirst({
        where: { id: cached.clipAssetId, userId: ownerId },
        select: { id: true },
      });
      if (stillThere) return { assetId: cached.clipAssetId, seconds: cached.seconds ?? seconds };
    }
    if (cached && cached.ownerId !== ownerId) return null;
    const row = await this.prisma.sceneClip.upsert({
      where: { sourceAssetId_providerId_promptHash_aspect: key },
      create: { ...key, ownerId, model: videoModelFor(providerId), status: 'pending' },
      update: { status: 'pending', error: null, clipAssetId: null },
    });
    try {
      const frame = after === null ? null : await this.frameAfter(ownerId, after.assetId);
      const result = await this.videos!.animate(ownerId, { sourceAssetId, frame, prompt, orientation, seconds, providerId });
      await this.prisma.sceneClip.update({
        where: { id: row.id },
        data: { status: 'ready', clipAssetId: result.asset.id, seconds: result.seconds, model: result.model },
      });
      return { assetId: result.asset.id, seconds: result.seconds };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`Scene clip failed for user ${ownerId}, asset ${sourceAssetId}: ${message}`);
      await this.prisma.sceneClip
        .update({ where: { id: row.id }, data: { status: 'failed', error: message.slice(0, MAX_ERROR_CHARS) } })
        .catch(() => undefined);
      return null;
    }
  }

  /** The last frame of a clip of the owner's library, as the source of the next shot. */
  private async frameAfter(ownerId: number, clipAssetId: number): Promise<{ bytes: Buffer; mimeType: string }> {
    const row = await this.prisma.userAsset.findFirst({
      where: { id: clipAssetId, userId: ownerId },
      select: { storedPath: true },
    });
    if (!row) throw new Error(`Clip ${clipAssetId} is no longer in the library.`);
    const storage = getObjectStorage();
    if (!storage) throw new Error('Object storage is not initialised.');
    const localPath = await storage.ensureLocal(assetObjectKey(row.storedPath));
    return { bytes: await this.lastFrameOf(localPath), mimeType: 'image/png' };
  }
}
