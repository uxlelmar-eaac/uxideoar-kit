import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { assertRenderJobCanSucceed } from '../domain/render-job.rules';
import { RENDER_JOB_STATUS, type RenderJob } from '../domain/render-job.type';
import { RENDER_ENGINE, type BackgroundLookup, type RenderEngine } from '../infrastructure/ffmpeg-render-engine';
import { AssetBackgrounds } from '../infrastructure/asset-backgrounds';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { buildStoryboard } from '../domain/render-storyboard';
import type { ClipTraits } from '../domain/scene-clip-engine';
import { NarrationPrepass } from './narration-prepass';
import { SceneAnimator } from './scene-animator';

const POLL_INTERVAL_MS = 2_000;
/** Progress band of the `animating` stage; the engine starts at 10 with the voice. */
const ANIMATING_FROM = 1;
const ANIMATING_TO = 9;

const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

class RenderCancelledError extends Error {
  constructor(jobId: string) {
    super(`Render job ${jobId} was cancelled`);
    this.name = 'RenderCancelledError';
  }
}

/**
 * Drains the queue: claims one job at a time, renders it and records the
 * outcome. It runs inside the API process but never blocks it, because the
 * render itself happens in a child process.
 */
@Injectable()
export class RenderJobWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RenderJobWorker.name);
  private timer: NodeJS.Timeout | null = null;
  private busy = false;

  constructor(
    private readonly repository: RenderJobRepository,
    @Inject(RENDER_ENGINE) private readonly engine: RenderEngine,
    private readonly backgrounds: AssetBackgrounds,
    @Optional() @Inject(SceneAnimator) private readonly animator: SceneAnimator | null = null,
    @Optional() @Inject(NarrationPrepass) private readonly prepass: NarrationPrepass | null = null,
  ) {}

  onModuleInit(): void {
    if (process.env.RENDER_WORKER_ENABLED === 'false') {
      this.logger.log('Render worker disabled by configuration');
      return;
    }
    this.timer = setInterval(() => void this.tick(), POLL_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** One pass over the queue. Calling it twice at once renders a single job. */
  async tick(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    try {
      const job = await this.repository.claimNextQueued();
      if (job) {
        await this.process(job);
      }
    } catch (error) {
      this.logger.error(`Could not poll the render queue: ${describeError(error)}`);
    } finally {
      this.busy = false;
    }
  }

  private async assertNotCancelled(jobId: string): Promise<void> {
    const current = await this.repository.findById(jobId);
    if (current?.status === RENDER_JOB_STATUS.CANCELLED) {
      throw new RenderCancelledError(jobId);
    }
  }

  /** Renders one claimed job and records success or failure, never rethrows. */
  async process(job: RenderJob): Promise<void> {
    try {
      await this.assertNotCancelled(job.id);
      const uploadedNarrationPath = await this.backgrounds.musicPathFor(
        job.ownerId,
        job.source.narrationAssetId ?? null,
      );
      // Scenes drawn by engines need the voice first: exact lengths and lip sync.
      const prepared =
        this.animator?.needsNarrationFirst(job) && this.prepass
          ? await this.prepass.prepare(job, job.scenes ?? buildStoryboard(job.source.scriptText).scenes, uploadedNarrationPath)
          : null;
      const animated = this.animator
        ? await this.animator.animate(
            job,
            async (done, total) => {
              await this.assertNotCancelled(job.id);
              await this.repository.reportProgress(
                job.id,
                `animating:${done}/${total}`,
                ANIMATING_FROM + Math.round(((ANIMATING_TO - ANIMATING_FROM) * done) / Math.max(1, total)),
              );
            },
            prepared,
          )
        : null;
      const rendered: RenderJob = animated ? { ...job, scenes: animated.scenes } : job;
      // The images are resolved before the engine starts: it builds one command.
      // New clips are in the library by now, so the lookup sees them.
      const library = await this.backgrounds.forOwner(job.ownerId);
      const clipSeconds = animated?.clipSeconds ?? new Map<number, number>();
      const clipChains = animated?.clipChains ?? new Map<number, readonly number[]>();
      const clipTraits = animated?.clipTraits ?? new Map<number, ClipTraits>();
      const backgrounds: BackgroundLookup = {
        pathFor: (assetId) => library.pathFor(assetId),
        clipSecondsFor: (assetId) => clipSeconds.get(assetId) ?? null,
        clipChainFor: (assetId) => clipChains.get(assetId) ?? null,
        clipTraitsFor: (assetId) => clipTraits.get(assetId) ?? null,
      };
      const musicPath = await this.backgrounds.musicPathFor(job.ownerId, job.source.musicAssetId);
      const narrationPath = prepared?.wavPath ?? uploadedNarrationPath;
      const artifacts = await this.engine.render(
        rendered,
        async (stage, progress) => {
          await this.assertNotCancelled(job.id);
          await this.repository.reportProgress(job.id, stage, progress);
        },
        backgrounds,
        musicPath,
        narrationPath,
      );
      await this.assertNotCancelled(job.id);
      assertRenderJobCanSucceed(artifacts);
      await this.repository.markSucceeded(job.id, artifacts);
      await this.repository.promoteStudioArtifacts(job, artifacts);
    } catch (error) {
      if (error instanceof RenderCancelledError) {
        this.logger.log(`Render job ${job.id} stopped after cancel`);
        return;
      }
      this.logger.warn(`Render job ${job.id} failed: ${describeError(error)}`);
      await this.repository.markFailed(job.id, describeError(error));
    }
  }
}
