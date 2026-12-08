import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ImageGenerationService } from '../../ai/application/image-generation.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import { assertClipRange } from '../../render/domain/render-finish';
import { findRenderTemplate } from '../../render/domain/render-template';
import {
  MAX_CUTS,
  buildCutsPrompt,
  buildPublishPrompt,
  coverImagePrompt,
  isTemplateId,
  parseCutsReply,
  parsePublish,
  parsePublishReply,
  type PublishPlatform,
} from '../domain/video';
import type { VideoDetailView } from './video.view';
import { VideosService, videoRuleError } from './videos.service';

export interface CutInput {
  title?: string;
  startMs?: number;
  endMs?: number;
  formatId?: string;
}

const CUT_TITLE_MAX = 80;
const PROPOSED_CUTS = 4;

/** The AI helpers and the cut list of a video. */
@Injectable()
export class VideoToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly videos: VideosService,
    private readonly engine: ScriptDraftService,
    private readonly images: ImageGenerationService,
  ) {}

  /** Title, description, hashtags (and chapters on YouTube) for one platform. */
  async generatePublish(
    ownerId: number,
    videoId: string,
    platform: PublishPlatform,
  ): Promise<VideoDetailView> {
    const video = await this.videos.requireOwned(ownerId, videoId);
    const { scenes } = await this.videos.timeline(ownerId, videoId);
    if (scenes.length === 0)
      throw new BadRequestException('El video aún no tiene guion ni escenas.');
    const { text } = await this.engine.complete(
      buildPublishPrompt({ title: video.title, platform, scenes }),
      {
        id: ownerId,
      },
    );
    const copy = parsePublishReply(text, platform, scenes);
    if (!copy)
      throw new BadGatewayException(
        'El motor no devolvió textos de publicación legibles.',
      );
    const publish = { ...parsePublish(video.publish), [platform]: copy };
    await this.prisma.video.update({
      where: { id: videoId },
      data: { publish: publish as unknown as Prisma.InputJsonValue },
    });
    return this.videos.get(ownerId, videoId);
  }

  /** The model reads the timeline and proposes self-contained stretches; they are added as cuts. */
  async proposeCuts(
    ownerId: number,
    videoId: string,
  ): Promise<VideoDetailView> {
    const video = await this.videos.requireOwned(ownerId, videoId);
    const { scenes } = await this.videos.timeline(ownerId, videoId);
    if (scenes.length < 2)
      throw new BadRequestException(
        'El video necesita escenas para proponer cortes.',
      );
    const existing = await this.prisma.videoCut.count({ where: { videoId } });
    const room = MAX_CUTS - existing;
    if (room <= 0)
      throw new BadRequestException(`Un video tiene hasta ${MAX_CUTS} cortes.`);
    const { text } = await this.engine.complete(
      buildCutsPrompt({
        title: video.title,
        scenes: scenes.slice(1),
        count: Math.min(PROPOSED_CUTS, room),
      }),
      { id: ownerId },
    );
    const proposals = parseCutsReply(text, scenes.slice(1));
    if (proposals.length === 0)
      throw new BadGatewayException('El motor no propuso cortes legibles.');
    const isVertical = (id: string) => {
      const frame = findRenderTemplate(id)?.frame;
      return frame !== undefined && frame.height > frame.width;
    };
    const formatId = video.formats.find(isVertical) ?? 'vertical-reel';
    await this.prisma.videoCut.createMany({
      data: proposals.slice(0, room).map(proposal => ({
        videoId,
        title: proposal.title,
        startMs: proposal.startMs,
        endMs: proposal.endMs,
        formatId,
        reason: proposal.reason || null,
      })),
    });
    return this.videos.get(ownerId, videoId);
  }

  async addCut(
    ownerId: number,
    videoId: string,
    input: CutInput,
  ): Promise<VideoDetailView> {
    await this.videos.requireOwned(ownerId, videoId);
    if (
      (await this.prisma.videoCut.count({ where: { videoId } })) >= MAX_CUTS
    ) {
      throw new BadRequestException(`Un video tiene hasta ${MAX_CUTS} cortes.`);
    }
    const range = this.range(input.startMs, input.endMs);
    await this.prisma.videoCut.create({
      data: {
        videoId,
        title: (input.title?.trim() || 'Corte').slice(0, CUT_TITLE_MAX),
        ...range,
        formatId: this.format(input.formatId ?? 'vertical-reel'),
      },
    });
    return this.videos.get(ownerId, videoId);
  }

  async updateCut(
    ownerId: number,
    videoId: string,
    cutId: string,
    input: CutInput,
  ): Promise<VideoDetailView> {
    await this.videos.requireOwned(ownerId, videoId);
    const cut = await this.requireCut(videoId, cutId);
    const range = this.range(
      input.startMs ?? cut.startMs,
      input.endMs ?? cut.endMs,
    );
    await this.prisma.videoCut.update({
      where: { id: cutId },
      data: {
        ...range,
        ...(input.title !== undefined
          ? { title: input.title.trim().slice(0, CUT_TITLE_MAX) || cut.title }
          : {}),
        ...(input.formatId !== undefined
          ? { formatId: this.format(input.formatId) }
          : {}),
      },
    });
    return this.videos.get(ownerId, videoId);
  }

  async deleteCut(
    ownerId: number,
    videoId: string,
    cutId: string,
  ): Promise<VideoDetailView> {
    await this.videos.requireOwned(ownerId, videoId);
    await this.requireCut(videoId, cutId);
    await this.prisma.videoCut.delete({ where: { id: cutId } });
    return this.videos.get(ownerId, videoId);
  }

  /** Paints a cover with the user's image key and uses it. */
  async generateCover(
    ownerId: number,
    videoId: string,
    prompt?: string,
  ): Promise<VideoDetailView> {
    const video = await this.videos.requireOwned(ownerId, videoId);
    const { scenes } = await this.videos.timeline(ownerId, videoId);
    const frame = findRenderTemplate(video.formats[0] ?? '')?.frame;
    const orientation =
      frame && frame.height > frame.width ? 'portrait' : 'landscape';
    const asset = await this.images.generate(
      ownerId,
      coverImagePrompt(video.title, scenes, prompt),
      orientation,
    );
    const current = (video.cover ?? {}) as Record<string, unknown>;
    return this.videos.update(ownerId, videoId, {
      cover: { ...current, assetId: asset.id, atMs: null },
    });
  }

  private range(startMs: number | undefined, endMs: number | undefined) {
    try {
      return assertClipRange({ startMs, endMs });
    } catch (error) {
      return videoRuleError(error);
    }
  }

  private format(formatId: string): string {
    if (!isTemplateId(formatId))
      throw new BadRequestException(`Unknown format: ${formatId}.`);
    return formatId;
  }

  private async requireCut(videoId: string, cutId: string) {
    const cut = await this.prisma.videoCut.findFirst({
      where: { id: cutId, videoId },
    });
    if (!cut) throw new NotFoundException('Cut not found.');
    return cut;
  }
}
