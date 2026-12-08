import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { isOwnVoiceRef } from '../../voices/application/voice-ref.guard';
import {
  RenderFinishRuleError,
  assertCaptionStyle,
  assertCover,
  assertQuality,
} from '../../render/domain/render-finish';
import { RENDER_LOOK_IDS } from '../../render/domain/render-job.type';
import { isVisualStyleId } from '../../render/domain/visual-style';
import {
  SceneAnimationRuleError,
  assertAnimation,
} from '../../render/domain/scene-animation';
import { FORMAT_TO_TEMPLATE } from '../../studio/application/studio-agent.pipeline';
import {
  TITLE_MAX_CHARS,
  VideoRuleError,
  assertFormats,
  assertPublish,
} from '../domain/video';
import {
  VIDEO_INCLUDE,
  toDetailView,
  toSummaryView,
  type VideoDetailView,
  type VideoSummaryView,
} from './video.view';
import {
  loadVideoSources,
  loadVideoTimeline,
  type VideoRenderSources,
  type VideoTimelineView,
} from './video-sources';
import { projectRenderLook, type RenderLook } from './project-render-look';
import { ownedVideoPicks, type VideoPicks } from './video-picks';

const LIST_LIMIT = 100;
const DEFAULT_TEMPLATE = 'explainer-horizontal';

export interface VideoCreate extends VideoPicks {
  title?: string;
  projectId?: string;
  scriptId?: string;
  audioTrackId?: string;
}

export interface VideoUpdate extends VideoPicks {
  title?: string;
  projectId?: string | null;
  scriptId?: string | null;
  audioTrackId?: string | null;
  brandKitId?: string | null;
  formats?: unknown;
  lookId?: string | null;
  visualStyleId?: string | null;
  voiceId?: string | null;
  quality?: unknown;
  captionStyle?: unknown;
  cover?: unknown;
  animation?: unknown;
  publish?: unknown;
}

export type { VideoRenderSources, VideoTimelineView } from './video-sources';

export const videoRuleError = (error: unknown): never => {
  if (
    error instanceof VideoRuleError ||
    error instanceof RenderFinishRuleError ||
    error instanceof SceneAnimationRuleError
  ) {
    throw new BadRequestException({ code: error.code, message: error.message });
  }
  throw error;
};

const checked = <T>(check: () => T): T => {
  try {
    return check();
  } catch (error) {
    return videoRuleError(error);
  }
};

const json = (value: unknown) => value as Prisma.InputJsonValue;

/** Workshop videos: ownership, the sources they assemble and their settings. */
@Injectable()
export class VideosService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: number, projectId?: string): Promise<VideoSummaryView[]> {
    const rows = await this.prisma.video.findMany({
      where: { ownerId, ...(projectId ? { projectId } : {}) },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
      include: VIDEO_INCLUDE,
    });
    return rows.map(toSummaryView);
  }

  /** From a project it takes the project's script, track and format; from a script, that script. */
  async create(ownerId: number, input: VideoCreate): Promise<VideoDetailView> {
    let title = input.title?.trim() ?? '';
    let scriptId = input.scriptId ?? null;
    let audioTrackId = input.audioTrackId ?? null;
    let formats: string[] = [];
    let look: RenderLook = {};
    if (input.projectId) {
      const project = await this.requireProject(ownerId, input.projectId);
      look = await projectRenderLook(this.prisma, ownerId, input.projectId);
      title ||= project.title;
      scriptId ??= project.scriptId;
      audioTrackId ??= project.audioTrackId;
      formats = [FORMAT_TO_TEMPLATE[project.formatId] ?? DEFAULT_TEMPLATE];
    }
    if (scriptId) title ||= (await this.requireScript(ownerId, scriptId)).title;
    if (audioTrackId) {
      const track = await this.requireTrack(ownerId, audioTrackId);
      title ||= track.title;
      scriptId ??= track.scriptId;
    }
    const row = await this.prisma.video.create({
      data: {
        ownerId,
        title: (title || 'Video sin título').slice(0, TITLE_MAX_CHARS),
        projectId: input.projectId ?? null,
        scriptId,
        audioTrackId,
        formats: formats.length > 0 ? formats : [DEFAULT_TEMPLATE],
        ...look,
        ...(await ownedVideoPicks(this.prisma, ownerId, input)),
      },
    });
    return this.get(ownerId, row.id);
  }

  /** A video for a project made before the workshop; its old renders become its history. */
  async importProject(
    ownerId: number,
    projectId: string,
  ): Promise<VideoDetailView> {
    const existing = await this.prisma.video.findFirst({
      where: { ownerId, projectId },
      orderBy: { createdAt: 'asc' },
    });
    const video = existing
      ? await this.get(ownerId, existing.id)
      : await this.create(ownerId, { projectId });
    await this.prisma.renderJob.updateMany({
      where: { ownerId, studioProjectId: projectId, videoId: null },
      data: { videoId: video.id },
    });
    return this.get(ownerId, video.id);
  }

  async get(ownerId: number, videoId: string): Promise<VideoDetailView> {
    const row = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
      include: { ...VIDEO_INCLUDE, cuts: { orderBy: { startMs: 'asc' } } },
    });
    if (!row) throw new NotFoundException('Video not found.');
    const scenes = row.projectId
      ? await this.prisma.projectArtifact.findUnique({
          where: {
            projectId_readyKey: {
              projectId: row.projectId,
              readyKey: 'scenes.json',
            },
          },
          select: { updatedAt: true },
        })
      : null;
    return toDetailView(row, scenes?.updatedAt ?? null);
  }

  /** 404 for missing and foreign videos alike, so ids cannot be probed. */
  async requireOwned(ownerId: number, videoId: string) {
    const row = await this.prisma.video.findFirst({
      where: { id: videoId, ownerId },
    });
    if (!row) throw new NotFoundException('Video not found.');
    return row;
  }

  async update(
    ownerId: number,
    videoId: string,
    input: VideoUpdate,
  ): Promise<VideoDetailView> {
    await this.requireOwned(ownerId, videoId);
    const data: Prisma.VideoUncheckedUpdateInput = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('The title cannot be empty.');
      data.title = title.slice(0, TITLE_MAX_CHARS);
    }
    if (input.projectId !== undefined) {
      if (input.projectId !== null)
        await this.requireProject(ownerId, input.projectId);
      data.projectId = input.projectId;
    }
    if (input.scriptId !== undefined) {
      if (input.scriptId !== null)
        await this.requireScript(ownerId, input.scriptId);
      data.scriptId = input.scriptId;
    }
    if (input.audioTrackId !== undefined) {
      if (input.audioTrackId !== null)
        await this.requireTrack(ownerId, input.audioTrackId);
      data.audioTrackId = input.audioTrackId;
    }
    if (input.brandKitId !== undefined) {
      if (input.brandKitId !== null) {
        const kit = await this.prisma.brandKit.findFirst({
          where: { id: input.brandKitId, ownerId },
        });
        if (!kit) throw new NotFoundException('Brand kit not found.');
      }
      data.brandKitId = input.brandKitId;
    }
    if (input.formats !== undefined) {
      const formats = checked(() => assertFormats(input.formats));
      if (formats.length === 0)
        throw new BadRequestException('Elige al menos un formato.');
      data.formats = formats;
    }
    if (input.lookId !== undefined) {
      if (
        input.lookId !== null &&
        !(RENDER_LOOK_IDS as readonly string[]).includes(input.lookId)
      ) {
        throw new BadRequestException(`Unknown look: ${input.lookId}.`);
      }
      data.lookId = input.lookId;
    }
    if (input.visualStyleId !== undefined) {
      if (
        input.visualStyleId !== null &&
        !isVisualStyleId(input.visualStyleId)
      ) {
        throw new BadRequestException(
          `Unknown visual style: ${input.visualStyleId}.`,
        );
      }
      data.visualStyleId = input.visualStyleId;
    }
    if (input.voiceId !== undefined) {
      if (
        input.voiceId !== null &&
        !(await isOwnVoiceRef(this.prisma, ownerId, input.voiceId))
      ) {
        throw new BadRequestException(`Unknown voice: ${input.voiceId}.`);
      }
      data.voiceId = input.voiceId;
    }
    if (input.quality !== undefined) {
      data.quality =
        input.quality === null
          ? Prisma.DbNull
          : json(checked(() => assertQuality(input.quality)));
    }
    if (input.captionStyle !== undefined) {
      data.captionStyle =
        input.captionStyle === null
          ? Prisma.DbNull
          : json(checked(() => assertCaptionStyle(input.captionStyle)));
    }
    if (input.cover !== undefined) {
      const cover =
        input.cover === null ? null : checked(() => assertCover(input.cover));
      if (cover?.assetId) await this.requireImage(ownerId, cover.assetId);
      data.cover = cover === null ? Prisma.DbNull : json(cover);
    }
    if (input.animation !== undefined) {
      data.animation =
        input.animation === null
          ? Prisma.DbNull
          : json(checked(() => assertAnimation(input.animation)));
    }
    if (input.publish !== undefined)
      data.publish = json(checked(() => assertPublish(input.publish)));
    Object.assign(data, await ownedVideoPicks(this.prisma, ownerId, input));
    await this.prisma.video.update({ where: { id: videoId }, data });
    return this.get(ownerId, videoId);
  }

  async remove(ownerId: number, videoId: string): Promise<void> {
    await this.requireOwned(ownerId, videoId);
    await this.prisma.video.delete({ where: { id: videoId } });
  }

  /** Script text, scenes and project narration for a render or a preview. */
  async sources(ownerId: number, videoId: string): Promise<VideoRenderSources> {
    const video = await this.requireOwned(ownerId, videoId);
    return loadVideoSources(this.prisma, ownerId, video);
  }

  /** The scenes on the video clock, the spoken words and the audio to preview with. */
  async timeline(ownerId: number, videoId: string): Promise<VideoTimelineView> {
    const video = await this.requireOwned(ownerId, videoId);
    return loadVideoTimeline(this.prisma, ownerId, video);
  }

  private async requireProject(ownerId: number, projectId: string) {
    const project = await this.prisma.studioProject.findFirst({
      where: { id: projectId, ownerId },
    });
    if (!project) throw new NotFoundException('Project not found.');
    return project;
  }

  private async requireScript(ownerId: number, scriptId: string) {
    const script = await this.prisma.script.findFirst({
      where: { id: scriptId, ownerId },
    });
    if (!script) throw new NotFoundException('Script not found.');
    return script;
  }

  private async requireTrack(ownerId: number, trackId: string) {
    const track = await this.prisma.audioTrack.findFirst({
      where: { id: trackId, ownerId },
    });
    if (!track) throw new NotFoundException('Audio track not found.');
    return track;
  }

  async requireImage(ownerId: number, assetId: number) {
    const asset = await this.prisma.userAsset.findFirst({
      where: { id: assetId, userId: ownerId },
    });
    if (!asset || asset.kind !== 'IMAGE')
      throw new BadRequestException('Elige una imagen de tu biblioteca.');
    return asset;
  }
}
