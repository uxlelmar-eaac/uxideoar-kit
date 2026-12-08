import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { SubtitleRange } from '../../../shared/subtitle-style';
import { renderWorkspaceRoot } from '../../render/infrastructure/render-workspace';
import { BASE_VIDEO_FILE } from '../../render/infrastructure/subtitle-final-pass';
import { SubtitleLinkRepository } from '../infrastructure/subtitle-link.repository';
import { SubtitleReapplyQueue } from './subtitle-reapply.queue';
import { SubtitleStylesService } from './subtitle-styles.service';

const MAX_RANGES = 50;

export interface VideoSubtitlesInput {
  readonly styleId?: string | null;
  readonly ranges?: unknown;
  readonly burn?: boolean | null;
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  );

/** Style, ranges and renders of one video's subtitles (tab «Subtítulos de tus videos»). */
@Injectable()
export class VideoSubtitlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly links: SubtitleLinkRepository,
    private readonly styles: SubtitleStylesService,
    private readonly queue: SubtitleReapplyQueue,
  ) {}

  private async requireVideo(ownerId: number, videoId: string) {
    const video = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
      select: { id: true, title: true },
    });
    if (!video) throw new NotFoundException('Video not found.');
    return video;
  }

  async get(ownerId: number, videoId: string) {
    const video = await this.requireVideo(ownerId, videoId);
    const link = await this.links.videoLink(videoId);
    const resolved = await this.queue.resolveFor(ownerId, videoId);
    const renders = await this.queue.latestRenders(videoId);
    return {
      videoId,
      title: video.title,
      migrationPending: link === null,
      styleId: link?.styleId ?? null,
      ranges: link?.ranges ?? [],
      burn: link?.burn ?? null,
      /** What renders burn now (video style, kit style, first-version style or Clásico). */
      effectiveStyle: resolved.styles[resolved.mainStyleId],
      renders: await Promise.all(
        renders.map(async render => ({
          id: render.id,
          templateId: render.templateId,
          cutId: render.cutId,
          createdAt: render.createdAt.toISOString(),
          hasBase: await exists(
            join(renderWorkspaceRoot(), render.id, BASE_VIDEO_FILE),
          ),
        })),
      ),
      reapplying: await this.queue.isBusy(videoId),
    };
  }

  private async checkRanges(
    ownerId: number,
    raw: unknown,
  ): Promise<SubtitleRange[]> {
    if (raw === undefined || raw === null) return [];
    if (!Array.isArray(raw) || raw.length > MAX_RANGES)
      throw new BadRequestException({
        code: 'SUBTITLE_RANGES_INVALID',
        message: 'Tramos no válidos.',
      });
    const ranges: SubtitleRange[] = [];
    for (const item of raw as Record<string, unknown>[]) {
      const fromCue = Number(item?.fromCue);
      const toCue = Number(item?.toCue);
      const styleId = typeof item?.styleId === 'string' ? item.styleId : '';
      if (
        !Number.isInteger(fromCue) ||
        !Number.isInteger(toCue) ||
        fromCue < 0 ||
        toCue < fromCue ||
        !styleId
      )
        throw new BadRequestException({
          code: 'SUBTITLE_RANGES_INVALID',
          message: 'Cada tramo necesita cues de inicio y fin y un estilo.',
        });
      await this.styles.requireVisible(ownerId, styleId);
      ranges.push({ fromCue, toCue, styleId });
    }
    return ranges.sort((a, b) => a.fromCue - b.fromCue);
  }

  async put(ownerId: number, videoId: string, input: VideoSubtitlesInput) {
    await this.requireVideo(ownerId, videoId);
    const current = await this.links.videoLink(videoId);
    const styleId =
      input.styleId === undefined ? (current?.styleId ?? null) : input.styleId;
    if (styleId) await this.styles.requireVisible(ownerId, styleId);
    const ranges =
      input.ranges === undefined
        ? [...(current?.ranges ?? [])]
        : await this.checkRanges(ownerId, input.ranges);
    const burn =
      input.burn === undefined ? (current?.burn ?? null) : input.burn;
    await this.links.setVideoLink(videoId, { styleId, ranges, burn });
    return this.get(ownerId, videoId);
  }

  async reapply(ownerId: number, videoId: string): Promise<{ queued: number }> {
    await this.requireVideo(ownerId, videoId);
    return { queued: await this.queue.enqueue(ownerId, [videoId]) };
  }

  /** «Reaplicar en N videos» of a style. */
  async reapplyStyle(
    ownerId: number,
    styleId: string,
  ): Promise<{ queued: number }> {
    await this.styles.requireVisible(ownerId, styleId);
    return {
      queued: await this.queue.enqueue(
        ownerId,
        await this.links.videosUsing(ownerId, styleId),
      ),
    };
  }

  async usage(ownerId: number, styleId: string) {
    await this.styles.requireVisible(ownerId, styleId);
    const ids = await this.links.videosUsing(ownerId, styleId);
    const videos = await this.prisma.video.findMany({
      where: { id: { in: ids }, ownerId },
      select: { id: true, title: true },
    });
    return { count: videos.length, videos };
  }

  /** Videos with at least one finished render, for the list of the tab. */
  async videosWithRenders(ownerId: number) {
    const rows = await this.prisma.video.findMany({
      where: { ownerId, renders: { some: { status: 'SUCCEEDED' } } },
      select: { id: true, title: true, updatedAt: true, formats: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    const busy = await this.queue.pending(rows.map(row => row.id));
    return rows.map(row => ({
      ...row,
      updatedAt: row.updatedAt.toISOString(),
      reapplying: busy.has(row.id),
    }));
  }
}
