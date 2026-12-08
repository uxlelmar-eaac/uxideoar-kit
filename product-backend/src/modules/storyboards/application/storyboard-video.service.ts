import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ScriptLinksService } from '../../scripts/application/script-links.service';
import {
  parseScriptBlocks,
  toNarration,
} from '../../scripts/domain/script-blocks';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import { DEFAULT_STYLE_CARD_ID } from '../../styles/domain/builtin-cards';
import type { VideoDetailView } from '../../videos/application/video.view';
import { VideosService } from '../../videos/application/videos.service';
import { StoryboardsService } from './storyboards.service';

/** A new video made of a storyboard: its project carries the script, the track and the scenes. */
@Injectable()
export class StoryboardVideoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storyboards: StoryboardsService,
    private readonly projects: StudioProjectService,
    private readonly scriptLinks: ScriptLinksService,
    private readonly videos: VideosService,
  ) {}

  async createVideo(
    ownerId: number,
    storyboardId: string,
  ): Promise<VideoDetailView> {
    const row = await this.storyboards.requireOwned(ownerId, storyboardId);
    const script = row.scriptId
      ? await this.prisma.script.findFirst({
          where: { id: row.scriptId, ownerId },
        })
      : null;
    const project = await this.projects.create(ownerId, {
      styleId: script?.styleId ?? DEFAULT_STYLE_CARD_ID,
      title: row.title,
      formatId: row.formatId,
    });
    if (script && toNarration(parseScriptBlocks(script.blocks)))
      await this.scriptLinks.linkProject(ownerId, script.id, project.id);
    if (row.audioTrackId)
      await this.prisma.studioProject.update({
        where: { id: project.id },
        data: { audioTrackId: row.audioTrackId },
      });
    await this.storyboards.linkProject(ownerId, storyboardId, project.id);
    const video = await this.videos.create(ownerId, { projectId: project.id });
    if (!row.visualStyleId && !row.lookId) return video;
    return this.videos.update(ownerId, video.id, {
      visualStyleId: row.visualStyleId,
      lookId: row.lookId,
    });
  }
}
