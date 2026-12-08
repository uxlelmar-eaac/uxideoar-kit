import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  RenderJobService,
  type CreateRenderJobCommand,
} from '../../render/application/render-job.service';
import {
  parseBrand,
  parseCover,
  parseQuality,
  type ClipRange,
} from '../../render/domain/render-finish';
import type { RenderJob } from '../../render/domain/render-job.type';
import { parseAnimation } from '../../render/domain/scene-animation';
import { withBurn } from '../../render/domain/render-subtitles';
import { SubtitleResolver } from '../../subtitles/application/subtitle-resolver.service';
import { queueVideoAvatarOverlays } from '../../avatars/application/video-avatar-autoapply';
import { assertFormats } from '../domain/video';
import { VideosService } from './videos.service';

const RENDER_HISTORY_LIMIT = 50;

/** Renders of a video: one job per format, cuts as ranges, and the history. */
@Injectable()
export class VideoRenderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideosService,
    private readonly renders: RenderJobService,
    private readonly subtitles: SubtitleResolver,
  ) {}

  /** Queues one render per format (all the video's formats when none are given). */
  async render(
    ownerId: number,
    videoId: string,
    formats?: string[],
    options: { burnSubtitles?: boolean } = {},
  ): Promise<RenderJob[]> {
    const video = await this.videos.requireOwned(ownerId, videoId);
    const chosen = formats?.length ? assertFormats(formats) : video.formats;
    if (chosen.length === 0)
      throw new BadRequestException('Elige al menos un formato.');
    const base = await this.command(ownerId, videoId, options.burnSubtitles);
    const jobs: RenderJob[] = [];
    for (const templateId of chosen) {
      jobs.push(
        await this.renders.create(
          { ...base, templateId },
          { id: ownerId, role: 'CLIENT' },
        ),
      );
    }
    await queueVideoAvatarOverlays(this.prisma, {
      ownerId,
      avatarId: video.avatarId,
      renderJobIds: jobs.map(job => job.id),
    });
    await this.touch(videoId);
    return jobs;
  }

  /** A cut is the whole video rendered in its format, then trimmed to its stretch. */
  async renderCut(
    ownerId: number,
    videoId: string,
    cutId: string,
  ): Promise<RenderJob> {
    await this.videos.requireOwned(ownerId, videoId);
    const cut = await this.prisma.videoCut.findFirst({
      where: { id: cutId, videoId },
    });
    if (!cut) throw new NotFoundException('Cut not found.');
    const base = await this.command(ownerId, videoId);
    const clipRange: ClipRange = { startMs: cut.startMs, endMs: cut.endMs };
    const job = await this.renders.create(
      {
        ...base,
        templateId: cut.formatId,
        cutId: cut.id,
        // A short is not the project's final video.
        studioProjectId: null,
        // A cut keeps the brand logo but not the intro and outro of the full video.
        finish: {
          ...base.finish,
          brand: base.finish?.brand
            ? { ...base.finish.brand, introAssetId: null, outroAssetId: null }
            : null,
          cover: base.finish?.cover
            ? { ...base.finish.cover, atMs: null }
            : null,
          clipRange,
        },
      },
      { id: ownerId, role: 'CLIENT' },
    );
    await this.touch(videoId);
    return job;
  }

  async history(ownerId: number, videoId: string): Promise<RenderJob[]> {
    await this.videos.requireOwned(ownerId, videoId);
    const page = await this.renders.list(
      { limit: RENDER_HISTORY_LIMIT, videoScope: videoId },
      { id: ownerId, role: 'CLIENT' },
    );
    return page.jobs;
  }

  /** Renders made outside the workshop (before it, or from the quick studio). */
  looseRenders(ownerId: number, cursor?: string, limit?: number) {
    return this.renders.list(
      { cursor, limit, videoScope: null },
      { id: ownerId, role: 'CLIENT' },
    );
  }

  /** What a render of the video asks for, before the format is chosen. */
  async command(
    ownerId: number,
    videoId: string,
    burnSubtitles?: boolean,
  ): Promise<CreateRenderJobCommand> {
    const video = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
      include: { brandKit: true, project: { select: { styleId: true } } },
    });
    if (!video) throw new NotFoundException('Video not found.');
    const sources = await this.videos.sources(ownerId, videoId);
    if (!sources.scriptText.trim()) {
      throw new BadRequestException({
        code: 'VIDEO_WITHOUT_SCRIPT',
        message:
          'El video no tiene guion ni escenas: elige un guion o un proyecto con escenas.',
      });
    }
    const kit = video.brandKit;
    const brand = kit
      ? parseBrand({
          logoAssetId: kit.logoAssetId,
          logoPosition: kit.logoPosition,
          logoOpacity: kit.logoOpacity,
          logoScale: kit.logoScale,
          introAssetId: kit.introAssetId,
          outroAssetId: kit.outroAssetId,
          primaryColor: kit.primaryColor,
          accentColor: kit.accentColor,
        })
      : null;
    const usesTrack = video.audioTrackId !== null;
    const subtitles = await this.subtitles.forVideo(ownerId, video, kit);
    return {
      organizationId: null,
      templateId: video.formats[0] ?? 'explainer-horizontal',
      scriptText: sources.scriptText,
      scenes: sources.scenes,
      voiceEnabled: true,
      voiceId:
        usesTrack || sources.narrationAssetId !== null ? null : video.voiceId,
      narrationAssetId: usesTrack ? null : sources.narrationAssetId,
      audioTrackId: video.audioTrackId,
      lookId: video.lookId,
      visualStyleId: video.visualStyleId,
      styleId: video.project?.styleId ?? null,
      studioProjectId: video.projectId,
      videoId: video.id,
      finish: {
        quality: parseQuality(video.quality),
        captionStyle:
          burnSubtitles === undefined
            ? subtitles
            : withBurn(subtitles, burnSubtitles),
        brand,
        cover: parseCover(video.cover),
        animation: parseAnimation(video.animation),
      },
    };
  }

  private async touch(videoId: string): Promise<void> {
    await this.prisma.video.update({
      where: { id: videoId },
      data: { updatedAt: new Date() },
    });
  }
}
