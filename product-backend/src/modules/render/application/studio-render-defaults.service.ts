import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { sidecarEndpointFromEnv } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AudioGenerationService } from '../../ai/application/audio-generation.service';
import {
  applyStudioDefaults,
  withoutCitations,
} from '../domain/studio-render-defaults';
import type { CreateRenderJobCommand } from './render-job.command';
import { SubtitleResolver } from '../../subtitles/application/subtitle-resolver.service';

/**
 * Loads what a studio render inherits: the owner's default brand kit and the
 * project's presenter (or, for a workshop video, the video's own presenter). A presenter with an ElevenLabs voice narrates through
 * the owner's key; when that fails the render keeps the catalog voice.
 */
@Injectable()
export class StudioRenderDefaults {
  private readonly logger = new Logger(StudioRenderDefaults.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly subtitles: SubtitleResolver,
    @Optional()
    @Inject(AudioGenerationService)
    private readonly audio: AudioGenerationService | null = null,
  ) {}

  async apply(
    command: CreateRenderJobCommand,
    ownerId: number,
  ): Promise<CreateRenderJobCommand> {
    const clean = withoutCitations(command);
    // Workshop videos and cuts carry their own brand choice; a video adds its presenter.
    if (clean.cutId) return clean;
    if (clean.videoId)
      return this.withVideoPresenter(clean, clean.videoId, ownerId);
    const kit = await this.prisma.brandKit.findFirst({
      where: { ownerId, isDefault: true },
    });
    const project = clean.studioProjectId
      ? await this.prisma.studioProject.findFirst({
          where: { id: clean.studioProjectId, ownerId },
          include: { presenter: true },
        })
      : null;
    const presenter = project?.presenter ?? null;
    if (!kit && !presenter) return clean;
    return applyStudioDefaults(clean, {
      kit,
      presenter,
      gpuAvatar:
        sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN') !== null,
      projectTitle: project?.title ?? null,
      subtitles: kit ? await this.subtitles.forKit(ownerId, kit) : null,
      presenterNarrationAssetId: await this.presenterNarration(
        clean,
        ownerId,
        presenter,
      ),
    });
  }

  private async withVideoPresenter(
    command: CreateRenderJobCommand,
    videoId: string,
    ownerId: number,
  ): Promise<CreateRenderJobCommand> {
    const video = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
      select: { presenter: true },
    });
    const presenter = video?.presenter ?? null;
    if (!presenter) return command;
    return applyStudioDefaults(command, {
      kit: null,
      presenter,
      gpuAvatar:
        sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN') !== null,
      projectTitle: null,
      subtitles: null,
      presenterNarrationAssetId: await this.presenterNarration(
        command,
        ownerId,
        presenter,
      ),
    });
  }

  private async presenterNarration(
    command: CreateRenderJobCommand,
    ownerId: number,
    presenter: { voiceProvider: string; voiceId: string } | null,
  ): Promise<number | null> {
    const needs =
      presenter?.voiceProvider === 'elevenlabs' &&
      command.voiceEnabled &&
      !command.narrationAssetId &&
      !command.audioTrackId;
    if (!needs || !this.audio) return null;
    try {
      const asset = await this.audio.narrate(
        ownerId,
        presenter.voiceId,
        command.scriptText,
      );
      return asset.id;
    } catch (error) {
      this.logger.warn(
        `Presenter voice skipped for user ${ownerId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }
}
