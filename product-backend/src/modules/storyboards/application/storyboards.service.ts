import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  parseScriptBlocks,
  toNarration,
} from '../../scripts/domain/script-blocks';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import {
  StoryboardRuleError,
  TITLE_MAX_CHARS,
  assertStoryboardScenes,
  filledScenes,
  parseStoryboardScenes,
  scenesFromNarration,
  syncScenesWithNarration,
  type StoryboardScene,
} from '../domain/storyboard';
import {
  STORYBOARD_INCLUDE,
  toDetailView,
  toSummaryView,
  type StoryboardDetailView,
  type StoryboardSummaryView,
} from './storyboard.view';

const LIST_LIMIT = 100;

export interface StoryboardCreate {
  title?: string;
  scriptId?: string;
  audioTrackId?: string;
  projectId?: string;
}

export interface StoryboardUpdate {
  title?: string;
  formatId?: string;
  visualStyleId?: string | null;
  lookId?: string | null;
  audioTrackId?: string | null;
  scenes?: unknown;
}

export const ruleError = (error: unknown): never => {
  if (error instanceof StoryboardRuleError) {
    throw new BadRequestException({ code: error.code, message: error.message });
  }
  throw error;
};

const json = (scenes: readonly StoryboardScene[]): Prisma.InputJsonValue =>
  scenes as unknown as Prisma.InputJsonValue;

/** Storyboards: ownership, edits, the script they come from and the projects whose scenes they write. */
@Injectable()
export class StoryboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: StudioProjectService,
  ) {}

  async list(ownerId: number): Promise<StoryboardSummaryView[]> {
    const rows = await this.prisma.storyboard.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
      include: STORYBOARD_INCLUDE,
    });
    return rows.map(toSummaryView);
  }

  /**
   * From a project it keeps the project's scenes (or splits its script); from a
   * script or a track it splits the script narration into scenes.
   */
  async create(
    ownerId: number,
    input: StoryboardCreate,
  ): Promise<StoryboardDetailView> {
    let title = input.title?.trim() ?? '';
    let scriptId = input.scriptId ?? null;
    let audioTrackId = input.audioTrackId ?? null;
    let formatId: string | undefined;
    let scenes: StoryboardScene[] = [];
    if (input.projectId) {
      const { project } = await this.projects.get(ownerId, input.projectId);
      title ||= project.title;
      scriptId ??= project.scriptId;
      audioTrackId ??= project.audioTrackId;
      formatId = project.formatId;
      const stored = await this.projects.getArtifactText(
        ownerId,
        input.projectId,
        'scenes.json',
      );
      scenes = stored ? parseStoryboardScenes(safeJson(stored)) : [];
    }
    if (audioTrackId) {
      const track = await this.requireTrack(ownerId, audioTrackId);
      scriptId ??= track.scriptId;
      title ||= track.title;
    }
    const script = scriptId
      ? await this.requireScript(ownerId, scriptId)
      : null;
    title ||= script?.title ?? '';
    if (scenes.length === 0 && script)
      scenes = scenesFromNarration(
        toNarration(parseScriptBlocks(script.blocks)),
      );
    if (scenes.length === 0 && input.projectId) {
      const text = await this.projects.getArtifactText(
        ownerId,
        input.projectId,
        'script.md',
      );
      if (text) scenes = scenesFromNarration(text);
    }
    const row = await this.prisma.storyboard.create({
      data: {
        ownerId,
        title: (title || 'Guion gráfico sin título').slice(0, TITLE_MAX_CHARS),
        scriptId: script?.id ?? null,
        audioTrackId,
        ...(formatId ? { formatId } : {}),
        scenes: json(scenes),
      },
    });
    if (input.projectId)
      await this.linkProject(ownerId, row.id, input.projectId);
    return this.get(ownerId, row.id);
  }

  async get(
    ownerId: number,
    storyboardId: string,
  ): Promise<StoryboardDetailView> {
    const row = await this.prisma.storyboard.findFirst({
      where: { id: storyboardId, ownerId },
      include: {
        ...STORYBOARD_INCLUDE,
        projects: {
          select: { id: true, title: true },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException('Storyboard not found.');
    return toDetailView(row);
  }

  /** 404 for missing and foreign storyboards alike, so ids cannot be probed. */
  async requireOwned(ownerId: number, storyboardId: string) {
    const row = await this.prisma.storyboard.findFirst({
      where: { id: storyboardId, ownerId },
    });
    if (!row) throw new NotFoundException('Storyboard not found.');
    return row;
  }

  async update(
    ownerId: number,
    storyboardId: string,
    input: StoryboardUpdate,
  ): Promise<StoryboardDetailView> {
    await this.requireOwned(ownerId, storyboardId);
    const data: Prisma.StoryboardUncheckedUpdateInput = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('The title cannot be empty.');
      data.title = title.slice(0, TITLE_MAX_CHARS);
    }
    if (input.formatId !== undefined) data.formatId = input.formatId;
    if (input.visualStyleId !== undefined)
      data.visualStyleId = input.visualStyleId;
    if (input.lookId !== undefined) data.lookId = input.lookId;
    if (input.audioTrackId !== undefined) {
      if (input.audioTrackId !== null)
        await this.requireTrack(ownerId, input.audioTrackId);
      data.audioTrackId = input.audioTrackId;
    }
    let scenes: StoryboardScene[] | null = null;
    if (input.scenes !== undefined) {
      try {
        scenes = assertStoryboardScenes(input.scenes);
      } catch (error) {
        ruleError(error);
      }
      data.scenes = json(scenes ?? []);
    }
    await this.prisma.storyboard.update({ where: { id: storyboardId }, data });
    if (scenes) await this.writeProjects(ownerId, storyboardId, scenes);
    return this.get(ownerId, storyboardId);
  }

  /** Saves new scenes (after illustrating or restoring) and writes them to the linked projects. */
  async saveScenes(
    ownerId: number,
    storyboardId: string,
    scenes: readonly StoryboardScene[],
  ): Promise<void> {
    await this.prisma.storyboard.update({
      where: { id: storyboardId },
      data: { scenes: json(scenes) },
    });
    await this.writeProjects(ownerId, storyboardId, scenes);
  }

  /** New script text replaces the scene texts; each scene keeps its image and settings by position. */
  async syncScript(
    ownerId: number,
    storyboardId: string,
  ): Promise<StoryboardScene[]> {
    const row = await this.requireOwned(ownerId, storyboardId);
    if (!row.scriptId)
      throw new BadRequestException('This storyboard is not tied to a script.');
    const script = await this.requireScript(ownerId, row.scriptId);
    const narration = toNarration(parseScriptBlocks(script.blocks));
    if (!narration.trim())
      throw new BadRequestException('The script has no text yet.');
    const scenes = syncScenesWithNarration(
      parseStoryboardScenes(row.scenes),
      narration,
    );
    await this.saveScenes(ownerId, storyboardId, scenes);
    return scenes;
  }

  async remove(ownerId: number, storyboardId: string): Promise<void> {
    await this.requireOwned(ownerId, storyboardId);
    await this.prisma.storyboard.delete({ where: { id: storyboardId } });
  }

  /** The project takes this storyboard's scenes now and after every save. */
  async linkProject(
    ownerId: number,
    storyboardId: string,
    projectId: string,
  ): Promise<StoryboardDetailView> {
    const row = await this.requireOwned(ownerId, storyboardId);
    await this.projects.get(ownerId, projectId);
    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { storyboardId },
    });
    await this.writeProject(
      ownerId,
      projectId,
      parseStoryboardScenes(row.scenes),
    );
    return this.get(ownerId, storyboardId);
  }

  private async writeProjects(
    ownerId: number,
    storyboardId: string,
    scenes: readonly StoryboardScene[],
  ) {
    const linked = await this.prisma.studioProject.findMany({
      where: { ownerId, storyboardId },
      select: { id: true },
    });
    for (const project of linked)
      await this.writeProject(ownerId, project.id, scenes);
  }

  /** `scenes.json` is what the render, the agent and the video workshop read. */
  private async writeProject(
    ownerId: number,
    projectId: string,
    scenes: readonly StoryboardScene[],
  ) {
    const filled = filledScenes(scenes);
    if (filled.length === 0) return;
    await this.projects.upsertArtifact(ownerId, projectId, {
      readyKey: 'scenes.json',
      kind: 'json',
      textContent: JSON.stringify(filled),
    });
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
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
}
