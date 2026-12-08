import { Inject, Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { rendersDir } from '../../../common/infrastructure/object-storage/storage-paths';
import type { RenderJob } from '../domain/render-job.type';
import { buildStoryboard } from '../domain/render-storyboard';
import { AssetBackgrounds } from '../infrastructure/asset-backgrounds';
import { NarrationPrepass } from './narration-prepass';
import { SceneAnimator } from './scene-animator';

const logger = new Logger('SceneClipPrefetch');

/**
 * Draws the scene clips of a video before its render is queued, so the
 * render finds them in `scene_clips` and only composes. It runs the same
 * narration prepass and animator as the worker, on a draft job that is
 * never stored; one prefetch per key (video and format) at a time.
 */
@Injectable()
export class SceneClipPrefetch implements OnModuleDestroy {
  private readonly running = new Map<string, AbortController>();
  private readonly workspaceRoot = rendersDir();

  constructor(
    private readonly animator: SceneAnimator,
    private readonly backgrounds: AssetBackgrounds,
    @Optional() @Inject(NarrationPrepass) private readonly prepass: NarrationPrepass | null = null,
  ) {}

  isRunning(keyPrefix: string): boolean {
    return [...this.running.keys()].some((key) => key.startsWith(keyPrefix));
  }

  /** Starts in the background; false when the same key is already being drawn. */
  start(key: string, job: RenderJob): boolean {
    if (this.running.has(key)) return false;
    const controller = new AbortController();
    this.running.set(key, controller);
    void this.run(job, controller.signal)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) logger.warn(`Prefetch ${key} stopped: ${String(error).slice(0, 200)}`);
      })
      .finally(() => {
        this.running.delete(key);
        void rm(join(this.workspaceRoot, job.id), { recursive: true, force: true });
      });
    return true;
  }

  onModuleDestroy(): void {
    for (const controller of this.running.values()) controller.abort();
  }

  private async run(job: RenderJob, signal: AbortSignal): Promise<void> {
    const uploaded = await this.backgrounds.musicPathFor(job.ownerId, job.source.narrationAssetId ?? null);
    const scenes = job.scenes ?? buildStoryboard(job.source.scriptText).scenes;
    const narration =
      this.animator.needsNarrationFirst(job) && this.prepass ? await this.prepass.prepare(job, scenes, uploaded, signal) : null;
    const result = await this.animator.animate(job, undefined, narration, signal);
    logger.log(`Prefetch of ${job.id}: ${result.animated} scenes drawn, ${result.failed} fell back`);
  }
}
