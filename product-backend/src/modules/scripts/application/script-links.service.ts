import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ResearchService } from '../../research/application/research.service';
import { parseResearchBrief } from '../../research/domain/research-brief';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import {
  blocksFromNarration,
  parseScriptBlocks,
  toNarration,
} from '../domain/script-blocks';
import { ScriptsService, TITLE_MAX_CHARS } from './scripts.service';
import type { ScriptDetailView } from './script.view';

/** Scripts and video projects: narrate a project with a script, or import a project's old `script.md`. */
@Injectable()
export class ScriptLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scripts: ScriptsService,
    private readonly projects: StudioProjectService,
    private readonly research: ResearchService,
  ) {}

  /**
   * Narrates a project: writes its `script.md`, remembers the link and, when
   * the script comes from a research with a brief, links that research too.
   */
  async linkProject(
    ownerId: number,
    scriptId: string,
    projectId: string,
  ): Promise<ScriptDetailView> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const narration = toNarration(parseScriptBlocks(row.blocks));
    if (!narration)
      throw new BadRequestException(
        'Write the script before using it in a video.',
      );
    await this.projects.upsertArtifact(ownerId, projectId, {
      readyKey: 'script.md',
      kind: 'markdown',
      textContent: narration,
    });
    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { scriptId },
    });
    const research = await this.scripts.researchOf(ownerId, row.researchId);
    if (research && parseResearchBrief(research.brief)) {
      await this.research.linkProject(ownerId, research.id, projectId);
    }
    return this.scripts.get(ownerId, scriptId);
  }

  /** Turns a project's plain `script.md` into a workshop script split into blocks. */
  async importFromProject(
    ownerId: number,
    projectId: string,
  ): Promise<ScriptDetailView> {
    const { project } = await this.projects.get(ownerId, projectId);
    const text = (
      await this.projects.getArtifactText(ownerId, projectId, 'script.md')
    )?.trim();
    if (!text)
      throw new BadRequestException('This project has no script to import.');
    const row = await this.prisma.script.create({
      data: {
        ownerId,
        title: project.title.slice(0, TITLE_MAX_CHARS),
        researchId: project.researchId,
        blocks: blocksFromNarration(text),
        status: 'READY',
        projects: { connect: { id: projectId } },
      },
    });
    return this.scripts.get(ownerId, row.id);
  }
}
