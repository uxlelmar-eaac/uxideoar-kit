import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { renderLimits } from '../../render/application/render-quota';
import {
  assertQueueRoom,
  normalizeSocialExport,
  SocialExportRuleError,
  type SocialExportRequest,
} from '../domain/social-export';
import { parsePublish, type PublishPlatform } from '../domain/video';
import { VideoRenderService } from './video-render.service';
import { VideoToolsService } from './video-tools.service';
import { VideosService } from './videos.service';

export interface SocialExportResult {
  readonly videoId: string;
  readonly jobs: readonly { id: string; templateId: string; status: string }[];
  readonly publish: ReturnType<typeof parsePublish>;
  /** Platforms whose texts could not be written (no AI provider, bad answer…). */
  readonly publishErrors: Partial<Record<PublishPlatform, string>>;
}

/**
 * One project out to social networks: its workshop video (made on first use)
 * renders in each chosen frame, with burned styled subtitles if asked, the
 * default brand kit, and title, description and hashtags per platform.
 */
@Injectable()
export class SocialExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideosService,
    private readonly rendering: VideoRenderService,
    private readonly tools: VideoToolsService,
  ) {}

  async export(
    ownerId: number,
    projectId: string,
    request: SocialExportRequest,
  ): Promise<SocialExportResult> {
    let plan;
    try {
      plan = normalizeSocialExport(request);
    } catch (error) {
      if (error instanceof SocialExportRuleError)
        throw new BadRequestException(error.message);
      throw error;
    }
    await this.assertRoom(ownerId, plan.templateIds.length);
    const video = await this.videos.importProject(ownerId, projectId);
    const row = await this.videos.requireOwned(ownerId, video.id);
    const kit = row.brandKitId
      ? null
      : await this.prisma.brandKit.findFirst({
          where: { ownerId, isDefault: true },
        });
    await this.prisma.video.update({
      where: { id: video.id },
      data: {
        formats: plan.templateIds,
        ...(kit ? { brandKitId: kit.id } : {}),
      },
    });
    const publishErrors: Partial<Record<PublishPlatform, string>> = {};
    for (const platform of plan.platforms) {
      try {
        await this.tools.generatePublish(ownerId, video.id, platform);
      } catch (error) {
        publishErrors[platform] =
          error instanceof Error ? error.message : String(error);
      }
    }
    const jobs = await this.rendering.render(
      ownerId,
      video.id,
      plan.templateIds,
      { burnSubtitles: plan.burnSubtitles },
    );
    const after = await this.videos.requireOwned(ownerId, video.id);
    return {
      videoId: video.id,
      jobs: jobs.map(job => ({
        id: job.id,
        templateId: job.source.templateId,
        status: job.status,
      })),
      publish: parsePublish(after.publish),
      publishErrors,
    };
  }

  private async assertRoom(ownerId: number, needed: number): Promise<void> {
    const openJobs = await this.prisma.renderJob.count({
      where: { ownerId, status: { in: ['QUEUED', 'RUNNING'] } },
    });
    try {
      assertQueueRoom(openJobs, needed, renderLimits().maxOpenJobs);
    } catch (error) {
      if (!(error instanceof SocialExportRuleError)) throw error;
      throw new HttpException(
        { code: 'RENDER_QUEUE_FULL', message: error.message },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
