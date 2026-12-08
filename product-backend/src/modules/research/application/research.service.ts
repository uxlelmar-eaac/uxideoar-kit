import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import { noteTitle } from '../domain/source-input';
import { briefToMarkdown, parseResearchBrief } from '../domain/research-brief';
import { ResearchRecovery } from './research-recovery';
import {
  toDetailView,
  toMessageView,
  toSummaryView,
  type ResearchDetailView,
  type ResearchMessageView,
  type ResearchSummaryView,
} from './research.view';

const LIST_LIMIT = 100;
const TITLE_MAX_CHARS = 120;
const PROJECT_RESEARCH_KEYS = ['research.md', 'brief.md'] as const;

export interface ResearchUpdate {
  title?: string;
  question?: string;
  brief?: unknown;
  chosenAngleId?: string | null;
}

const COUNTS = {
  _count: { select: { sources: true, projects: true } },
} as const;

/** Research workshop entities: ownership, edits, messages and the link to video projects. */
@Injectable()
export class ResearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: StudioProjectService,
    private readonly recovery: ResearchRecovery,
  ) {}

  async list(ownerId: number): Promise<ResearchSummaryView[]> {
    await this.recovery.failStale(ownerId);
    const rows = await this.prisma.research.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
      include: COUNTS,
    });
    return rows.map(toSummaryView);
  }

  async create(
    ownerId: number,
    input: { question: string; title?: string },
  ): Promise<ResearchDetailView> {
    const question = input.question.trim();
    if (!question)
      throw new BadRequestException('Write what you want to research.');
    const row = await this.prisma.research.create({
      data: {
        ownerId,
        question,
        title: (
          input.title?.trim() || noteTitle(question, TITLE_MAX_CHARS)
        ).slice(0, TITLE_MAX_CHARS),
      },
    });
    return this.get(ownerId, row.id);
  }

  async get(ownerId: number, researchId: string): Promise<ResearchDetailView> {
    await this.recovery.failStale(ownerId);
    const row = await this.prisma.research.findFirst({
      where: { id: researchId, ownerId },
      include: {
        ...COUNTS,
        sources: { orderBy: { createdAt: 'asc' } },
        projects: {
          select: { id: true, title: true },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException('Research not found.');
    return toDetailView(row);
  }

  /** 404 for missing and foreign research alike, so ids cannot be probed. */
  async requireOwned(ownerId: number, researchId: string) {
    const row = await this.prisma.research.findFirst({
      where: { id: researchId, ownerId },
    });
    if (!row) throw new NotFoundException('Research not found.');
    return row;
  }

  async update(
    ownerId: number,
    researchId: string,
    input: ResearchUpdate,
  ): Promise<ResearchDetailView> {
    await this.requireOwned(ownerId, researchId);
    const data: Prisma.ResearchUpdateInput = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('The title cannot be empty.');
      data.title = title.slice(0, TITLE_MAX_CHARS);
    }
    if (input.question !== undefined) {
      const question = input.question.trim();
      if (!question)
        throw new BadRequestException('The question cannot be empty.');
      data.question = question;
    }
    if (input.brief !== undefined) {
      const brief = parseResearchBrief(input.brief);
      if (!brief)
        throw new BadRequestException(
          'The brief does not have the expected shape.',
        );
      data.brief = brief;
    }
    if (input.chosenAngleId !== undefined)
      data.chosenAngleId = input.chosenAngleId;
    await this.prisma.research.update({ where: { id: researchId }, data });
    return this.get(ownerId, researchId);
  }

  async remove(ownerId: number, researchId: string): Promise<void> {
    await this.requireOwned(ownerId, researchId);
    await this.prisma.research.delete({ where: { id: researchId } });
  }

  async messages(
    ownerId: number,
    researchId: string,
  ): Promise<ResearchMessageView[]> {
    await this.requireOwned(ownerId, researchId);
    const rows = await this.prisma.researchMessage.findMany({
      where: { researchId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMessageView);
  }

  /** The brief as markdown, with the chosen angle and the cited sources numbered. */
  async markdown(ownerId: number, researchId: string): Promise<string> {
    const detail = await this.get(ownerId, researchId);
    if (!detail.brief)
      throw new BadRequestException('Run the research before using it.');
    const sources = detail.sources.filter(
      source => source.included && source.status === 'READY',
    );
    return briefToMarkdown(detail.brief, {
      title: detail.title,
      question: detail.question,
      chosenAngleId: detail.chosenAngleId,
      sources: sources.map(source => ({
        id: source.id,
        title: source.title,
        url: source.url,
      })),
    });
  }

  /** Feeds a project's script: writes its `research.md` and remembers the link. */
  async linkProject(
    ownerId: number,
    researchId: string,
    projectId: string,
  ): Promise<ResearchDetailView> {
    const markdown = await this.markdown(ownerId, researchId);
    await this.projects.upsertArtifact(ownerId, projectId, {
      readyKey: 'research.md',
      kind: 'markdown',
      textContent: markdown,
    });
    await this.prisma.studioProject.update({
      where: { id: projectId },
      data: { researchId },
    });
    return this.get(ownerId, researchId);
  }

  /** Turns a project's old `research.md` / `brief.md` into a workshop research with one note source. */
  async importFromProject(
    ownerId: number,
    projectId: string,
  ): Promise<ResearchDetailView> {
    const { project } = await this.projects.get(ownerId, projectId);
    let text: string | null = null;
    for (const readyKey of PROJECT_RESEARCH_KEYS) {
      text =
        (
          await this.projects.getArtifactText(ownerId, projectId, readyKey)
        )?.trim() || null;
      if (text) break;
    }
    if (!text)
      throw new BadRequestException('This project has no research to import.');
    const research = await this.prisma.research.create({
      data: {
        ownerId,
        title: project.title.slice(0, TITLE_MAX_CHARS),
        question: project.brief?.trim() || project.title,
        sources: {
          create: {
            kind: 'NOTE',
            title: `Investigación de «${project.title}»`.slice(0, 300),
            text,
            status: 'READY',
            meta: { importedFromProjectId: projectId },
          },
        },
        projects: { connect: { id: projectId } },
      },
    });
    return this.get(ownerId, research.id);
  }
}
