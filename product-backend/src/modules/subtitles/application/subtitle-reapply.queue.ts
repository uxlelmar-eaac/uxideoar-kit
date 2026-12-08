import {
  Injectable,
  Logger,
  NotFoundException,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { RenderJobService } from '../../render/application/render-job.service';
import type { RenderSubtitles } from '../../render/domain/render-subtitles';
import { isSubtitleSchemaMissing } from '../infrastructure/subtitle-migration';
import { SubtitleResolver } from './subtitle-resolver.service';

export interface VideoRenderRef {
  readonly id: string;
  readonly templateId: string;
  readonly cutId: string | null;
  readonly createdAt: Date;
}

export interface ReapplyResult {
  readonly applied: number;
  /** Renders that could not take the subtitles (the others still did). */
  readonly failed: readonly {
    readonly renderId: string;
    readonly reason: string;
  }[];
}

interface Request {
  readonly ownerId: number;
  readonly videoId: string;
  readonly requestedAt: Date;
}

const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * «Reaplicar»: the video's current subtitles go onto its latest finished
 * render of each format and cut, one video at a time in the background.
 * Requests live in `subtitle_reapply_requests`, so a restart resumes them;
 * a render that fails is logged and the next one still runs. Until that
 * migration is applied the queue keeps the requests in memory.
 */
@Injectable()
export class SubtitleReapplyQueue implements OnApplicationBootstrap {
  private readonly logger = new Logger(SubtitleReapplyQueue.name);
  private readonly memory = new Map<string, Request>();
  private draining = false;
  private durable = true;

  constructor(
    private readonly prisma: PrismaService,
    private readonly resolver: SubtitleResolver,
    private readonly renderJobs: RenderJobService,
  ) {}

  /** Resumes the requests a restart left behind (where renders run). */
  onApplicationBootstrap(): void {
    if (process.env.RENDER_WORKER_ENABLED === 'false') return;
    void this.drain();
  }

  /** Videos of these ids with a reapply still pending. */
  async pending(videoIds: readonly string[]): Promise<Set<string>> {
    const busy = new Set(videoIds.filter(id => this.memory.has(id)));
    if (!this.durable || videoIds.length === 0) return busy;
    const rows = await this.store(() =>
      this.prisma.subtitleReapply.findMany({
        where: { videoId: { in: [...videoIds] } },
        select: { videoId: true },
      }),
    );
    for (const row of rows ?? []) busy.add(row.videoId);
    return busy;
  }

  async isBusy(videoId: string): Promise<boolean> {
    return (await this.pending([videoId])).has(videoId);
  }

  /** Latest succeeded render per format and cut. */
  async latestRenders(videoId: string): Promise<VideoRenderRef[]> {
    const rows = await this.prisma.renderJob.findMany({
      where: { videoId, status: 'SUCCEEDED' },
      orderBy: { createdAt: 'desc' },
      select: { id: true, templateId: true, cutId: true, createdAt: true },
      take: 100,
    });
    const seen = new Set<string>();
    return rows.filter(row => {
      const key = `${row.templateId}:${row.cutId ?? ''}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  async resolveFor(ownerId: number, videoId: string): Promise<RenderSubtitles> {
    const video = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
      include: { brandKit: true },
    });
    if (!video) throw new NotFoundException('Video not found.');
    return this.resolver.forVideo(ownerId, video, video.brandKit);
  }

  /** Stores the requests (a newer one replaces the older) and starts the worker. */
  async enqueue(ownerId: number, videoIds: readonly string[]): Promise<number> {
    const requestedAt = new Date();
    for (const videoId of new Set(videoIds)) {
      const saved = await this.store(() =>
        this.prisma.subtitleReapply.upsert({
          where: { videoId },
          create: { videoId, ownerId, requestedAt },
          update: { ownerId, requestedAt },
        }),
      );
      if (!saved) this.memory.set(videoId, { ownerId, videoId, requestedAt });
    }
    void this.drain();
    return videoIds.length;
  }

  /** Applies now and waits (one video). One failing render does not stop the rest. */
  async applyNow(ownerId: number, videoId: string): Promise<ReapplyResult> {
    const subtitles = await this.resolveFor(ownerId, videoId);
    const renders = await this.latestRenders(videoId);
    let applied = 0;
    const failed: { renderId: string; reason: string }[] = [];
    for (const render of renders) {
      try {
        await this.renderJobs.applySubtitles(render.id, subtitles, {
          id: ownerId,
          role: 'CLIENT',
        });
        applied += 1;
      } catch (error) {
        failed.push({ renderId: render.id, reason: reasonOf(error) });
        this.logger.warn(
          `Subtitle reapply failed for render ${render.id} of video ${videoId}: ${reasonOf(error)}`,
        );
      }
    }
    return { applied, failed };
  }

  private async next(): Promise<Request | null> {
    const row = this.durable
      ? await this.store(() =>
          this.prisma.subtitleReapply.findFirst({
            orderBy: { requestedAt: 'asc' },
          }),
        )
      : null;
    if (row) return row;
    const [first] = [...this.memory.values()].sort(
      (a, b) => a.requestedAt.getTime() - b.requestedAt.getTime(),
    );
    return first ?? null;
  }

  /** Done with this request; a newer request for the video stays queued. */
  private async finish(request: Request): Promise<void> {
    const kept = this.memory.get(request.videoId);
    if (kept && kept.requestedAt.getTime() === request.requestedAt.getTime())
      this.memory.delete(request.videoId);
    if (this.durable)
      await this.store(() =>
        this.prisma.subtitleReapply.deleteMany({
          where: { videoId: request.videoId, requestedAt: request.requestedAt },
        }),
      );
  }

  private async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      for (
        let request = await this.next();
        request;
        request = await this.next()
      ) {
        try {
          const result = await this.applyNow(request.ownerId, request.videoId);
          if (result.failed.length > 0)
            this.logger.warn(
              `Subtitle reapply of video ${request.videoId}: ${result.applied} applied, ${result.failed.length} failed`,
            );
        } catch (error) {
          this.logger.warn(
            `Subtitle reapply failed for video ${request.videoId}: ${reasonOf(error)}`,
          );
        } finally {
          await this.finish(request);
        }
      }
    } catch (error) {
      this.logger.error(`Subtitle reapply queue stopped: ${reasonOf(error)}`);
    } finally {
      this.draining = false;
    }
  }

  /** Runs a query on the requests table; null (and memory from now on) while it is missing. */
  private async store<T>(query: () => Promise<T>): Promise<T | null> {
    if (!this.durable) return null;
    try {
      return await query();
    } catch (error) {
      if (!isSubtitleSchemaMissing(error)) throw error;
      this.durable = false;
      this.logger.warn(
        'subtitle_reapply_requests is missing (migration 20261121010000_subtitle_reapply_queue): reapply requests stay in memory.',
      );
      return null;
    }
  }
}
