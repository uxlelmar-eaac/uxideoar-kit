import { Injectable, Logger } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { access, copyFile, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { outputSize } from '../domain/render-finish';
import {
  fallbackRenderTemplate,
  findRenderTemplate,
} from '../domain/render-template';
import { classicSubtitles } from '../domain/render-subtitles';
import { runProcessWithSpawn } from '../infrastructure/process-runner';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import {
  BASE_VIDEO_FILE,
  runSubtitleFinalPass,
} from '../infrastructure/subtitle-final-pass';

/** A layer composed over a finished video (today, the avatar overlay). */
export interface VideoLayer {
  /** Composes the layer again from the base video; false when there is none. */
  reapply(jobId: string): Promise<boolean>;
  /** A burned-captions re-render became a new job: carry the layer over. */
  carryOver(fromJobId: string, toJobId: string): Promise<void>;
}

/** `video.mp4` without layers (with its subtitles), kept while a layer is on. */
export const ORIGINAL_VIDEO_FILE = 'video.original.mp4';

/** Emphasised words per cue of a job (AI or manual marks), when any. */
export type EmphasisSource = (
  jobId: string,
) => Promise<Record<number, number[]> | null>;

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

/**
 * Keeps the order render, layers, then subtitles (PLAN-SUBTITULOS). Jobs with
 * `video.base.mp4` compose their layers over that clean base and burn the
 * subtitles last, above the avatar. Older jobs (no base) keep the base in
 * `video.original.mp4` with subtitles already burned under the layers.
 */
@Injectable()
export class RenderVideoLayers {
  private readonly logger = new Logger(RenderVideoLayers.name);
  private readonly layers: VideoLayer[] = [];
  private emphasisSource: EmphasisSource | null = null;

  constructor(private readonly repository: RenderJobRepository) {}

  register(layer: VideoLayer): void {
    this.layers.push(layer);
  }

  originalPathOf(videoPath: string): string {
    return join(dirname(videoPath), ORIGINAL_VIDEO_FILE);
  }

  /** The video a new pass must start from: the base when a layer is on. */
  async basePathOf(videoPath: string): Promise<string> {
    const original = this.originalPathOf(videoPath);
    return (await exists(original)) ? original : videoPath;
  }

  /** Size and checksum of `video.mp4` after it changed on disk. */
  async refreshMeta(jobId: string, videoPath: string): Promise<void> {
    const [fileStat, content] = await Promise.all([
      stat(videoPath),
      readFile(videoPath),
    ]);
    await this.repository.updateVideoArtifactMeta(jobId, {
      byteSize: fileStat.size,
      checksumSha256: createHash('sha256').update(content).digest('hex'),
    });
  }

  setEmphasisSource(source: EmphasisSource): void {
    this.emphasisSource = source;
  }

  baseVideoOf(videoPath: string): string {
    return join(dirname(videoPath), BASE_VIDEO_FILE);
  }

  /** True for jobs rendered with the final subtitle pass. */
  hasCleanBase(videoPath: string): Promise<boolean> {
    return exists(this.baseVideoOf(videoPath));
  }

  /** What a layer composes over: the clean base, or for older jobs the original. */
  async layerSourceOf(videoPath: string): Promise<string> {
    const base = this.baseVideoOf(videoPath);
    return (await exists(base)) ? base : this.basePathOf(videoPath);
  }

  /** A layer finished in `composedPath`: burn the subtitles over it into `video.mp4`. */
  async finishLayered(
    jobId: string,
    composedPath: string,
    videoPath: string,
  ): Promise<void> {
    if (await this.hasCleanBase(videoPath))
      await this.subtitlePass(jobId, composedPath, videoPath);
    else await copyFile(composedPath, videoPath);
    await this.refreshMeta(jobId, videoPath);
  }

  /**
   * Burns the job's subtitles again (edited cues, another style or ranges)
   * over the clean base and puts the layers back. False for older jobs.
   */
  async reburnFromBase(jobId: string, videoPath: string): Promise<boolean> {
    if (!(await this.hasCleanBase(videoPath))) return false;
    await this.subtitlePass(jobId, this.baseVideoOf(videoPath), videoPath);
    const original = this.originalPathOf(videoPath);
    if (await exists(original)) {
      await copyFile(videoPath, original);
      await this.reapply(jobId);
    }
    await this.refreshMeta(jobId, videoPath);
    return true;
  }

  private async subtitlePass(
    jobId: string,
    inputPath: string,
    outputPath: string,
  ): Promise<void> {
    const job = await this.repository.findById(jobId);
    if (!job) throw new Error(`Render job ${jobId} not found`);
    const directory = dirname(outputPath);
    const template =
      findRenderTemplate(job.source.templateId) ?? fallbackRenderTemplate();
    const srt = await readFile(join(directory, 'subtitles.srt'), 'utf8').catch(
      () => '',
    );
    const emphasis =
      (await this.emphasisSource?.(jobId).catch(() => null)) ?? undefined;
    await runSubtitleFinalPass(
      (command, args) => runProcessWithSpawn(command, args),
      {
        jobDirectory: directory,
        inputPath,
        outputPath,
        subtitles: job.source.captionStyle ?? classicSubtitles(),
        srt,
        canvas: outputSize(template.frame, job.source.quality ?? null),
        quality: job.source.quality ?? null,
        emphasis,
      },
    );
  }

  async reapply(jobId: string): Promise<boolean> {
    let applied = false;
    for (const layer of this.layers) {
      try {
        applied = (await layer.reapply(jobId)) || applied;
      } catch (error) {
        this.logger.warn(`Layer reapply failed for ${jobId}: ${String(error)}`);
      }
    }
    return applied;
  }

  async carryOver(fromJobId: string, toJobId: string): Promise<void> {
    for (const layer of this.layers) {
      await layer.carryOver(fromJobId, toJobId).catch((error: unknown) => {
        this.logger.warn(
          `Layer carry-over failed for ${fromJobId}: ${String(error)}`,
        );
      });
    }
  }
}
