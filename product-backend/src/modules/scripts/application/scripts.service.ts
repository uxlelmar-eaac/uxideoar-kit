import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  MAX_DURATION_SECONDS,
  MIN_DURATION_SECONDS,
  isScriptDraftTone,
} from '../../render/domain/script-draft';
import {
  parseResearchBrief,
  type ResearchBrief,
} from '../../research/domain/research-brief';
import { StudioProjectService } from '../../studio/application/studio-project.service';
import {
  ScriptRuleError,
  assertScriptBlocks,
  parseScriptBlocks,
  parseScriptPublish,
  scriptToMarkdown,
  toNarration,
  type ScriptBlock,
} from '../domain/script-blocks';
import { reviewScript } from '../domain/script-review';
import {
  toDetailView,
  toMessageView,
  toSummaryView,
  type ScriptDetailView,
  type ScriptMessageView,
  type ScriptSummaryView,
} from './script.view';
import { failStaleWriting } from './script-recovery';
import { saveScriptSnapshot, type VersionOrigin } from './script-snapshot';

const LIST_LIMIT = 100;
export const TITLE_MAX_CHARS = 120;

export interface ScriptCreate {
  title?: string;
  researchId?: string;
  angleId?: string;
  factIds?: string[];
  tone?: string;
  durationSeconds?: number;
  styleId?: string;
  /** Project that should use the new script right away. */
  projectId?: string;
}

export interface ScriptUpdate {
  title?: string;
  researchId?: string | null;
  angleId?: string | null;
  factIds?: string[];
  tone?: string;
  durationSeconds?: number;
  styleId?: string | null;
  blocks?: unknown;
  publish?: unknown;
  /** Keep the current blocks as a version before replacing them (AI changes). */
  snapshot?: { origin: VersionOrigin; label: string };
}

const INCLUDE = {
  research: { select: { id: true, title: true } },
  _count: { select: { projects: true } },
} as const;

const ruleError = (error: unknown): never => {
  if (error instanceof ScriptRuleError) {
    throw new BadRequestException({ code: error.code, message: error.message });
  }
  throw error;
};

/** Script workshop entities: ownership, edits, chat history and markdown (versions and video links have their own services). */
@Injectable()
export class ScriptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: StudioProjectService,
  ) {}

  async list(ownerId: number): Promise<ScriptSummaryView[]> {
    await failStaleWriting(this.prisma, ownerId);
    const rows = await this.prisma.script.findMany({
      where: { ownerId },
      orderBy: { updatedAt: 'desc' },
      take: LIST_LIMIT,
      include: INCLUDE,
    });
    return rows.map(toSummaryView);
  }

  async create(
    ownerId: number,
    input: ScriptCreate,
  ): Promise<ScriptDetailView> {
    let title = input.title?.trim() ?? '';
    let angleId = input.angleId ?? null;
    let factIds = input.factIds;
    if (input.researchId) {
      const research = await this.requireResearch(ownerId, input.researchId);
      const brief = parseResearchBrief(research.brief);
      title ||= research.title;
      angleId ??= research.chosenAngleId;
      factIds ??= defaultFactIds(brief);
    }
    if (input.projectId) {
      const { project } = await this.projects.get(ownerId, input.projectId);
      title ||= project.title;
    }
    const row = await this.prisma.script.create({
      data: {
        ownerId,
        title: (title || 'Guion sin título').slice(0, TITLE_MAX_CHARS),
        researchId: input.researchId ?? null,
        angleId,
        factIds: factIds ?? [],
        tone: this.tone(input.tone),
        durationSeconds: this.duration(input.durationSeconds),
        styleId: input.styleId?.trim() || null,
      },
    });
    if (input.projectId) {
      await this.prisma.studioProject.update({
        where: { id: input.projectId },
        data: { scriptId: row.id },
      });
    }
    return this.get(ownerId, row.id);
  }

  async get(ownerId: number, scriptId: string): Promise<ScriptDetailView> {
    await failStaleWriting(this.prisma, ownerId);
    const row = await this.prisma.script.findFirst({
      where: { id: scriptId, ownerId },
      include: {
        ...INCLUDE,
        projects: {
          select: { id: true, title: true },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });
    if (!row) throw new NotFoundException('Script not found.');
    const brief = await this.briefOf(ownerId, row.researchId);
    const review = reviewScript(parseScriptBlocks(row.blocks), {
      durationSeconds: row.durationSeconds,
      facts: brief?.facts ?? [],
    });
    return toDetailView(row, review);
  }

  /** 404 for missing and foreign scripts alike, so ids cannot be probed. */
  async requireOwned(ownerId: number, scriptId: string) {
    const row = await this.prisma.script.findFirst({
      where: { id: scriptId, ownerId },
    });
    if (!row) throw new NotFoundException('Script not found.');
    return row;
  }

  /** The research brief behind a script, or null when it has none (or it was deleted). */
  async briefOf(
    ownerId: number,
    researchId: string | null,
  ): Promise<ResearchBrief | null> {
    if (!researchId) return null;
    const research = await this.prisma.research.findFirst({
      where: { id: researchId, ownerId },
      select: { brief: true },
    });
    return parseResearchBrief(research?.brief);
  }

  async researchOf(ownerId: number, researchId: string | null) {
    if (!researchId) return null;
    return this.prisma.research.findFirst({
      where: { id: researchId, ownerId },
    });
  }

  async update(
    ownerId: number,
    scriptId: string,
    input: ScriptUpdate,
  ): Promise<ScriptDetailView> {
    const current = await this.requireOwned(ownerId, scriptId);
    const data: Prisma.ScriptUncheckedUpdateInput = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title) throw new BadRequestException('The title cannot be empty.');
      data.title = title.slice(0, TITLE_MAX_CHARS);
    }
    if (
      input.researchId !== undefined &&
      input.researchId !== current.researchId
    ) {
      data.researchId = input.researchId;
      if (input.researchId) {
        const research = await this.requireResearch(ownerId, input.researchId);
        if (input.factIds === undefined)
          data.factIds = defaultFactIds(parseResearchBrief(research.brief));
        if (input.angleId === undefined) data.angleId = research.chosenAngleId;
      } else {
        if (input.factIds === undefined) data.factIds = [];
        if (input.angleId === undefined) data.angleId = null;
      }
    }
    if (input.angleId !== undefined) data.angleId = input.angleId;
    if (input.factIds !== undefined) data.factIds = input.factIds;
    if (input.tone !== undefined) data.tone = this.tone(input.tone);
    if (input.durationSeconds !== undefined)
      data.durationSeconds = this.duration(input.durationSeconds);
    if (input.styleId !== undefined)
      data.styleId = input.styleId?.trim() || null;
    if (input.publish !== undefined) {
      const publish = parseScriptPublish(input.publish);
      if (!publish)
        throw new BadRequestException(
          'The publish copy does not have the expected shape.',
        );
      data.publish = publish as unknown as Prisma.InputJsonValue;
    }
    if (input.blocks !== undefined) {
      let blocks: ScriptBlock[] = [];
      try {
        blocks = assertScriptBlocks(input.blocks);
      } catch (error) {
        ruleError(error);
      }
      if (input.snapshot) {
        await saveScriptSnapshot(
          this.prisma,
          scriptId,
          parseScriptBlocks(current.blocks),
          input.snapshot,
        );
      }
      data.blocks = blocks;
      data.status = toNarration(blocks) ? 'READY' : 'DRAFT';
      data.lastError = null;
    }
    await this.prisma.script.update({ where: { id: scriptId }, data });
    return this.get(ownerId, scriptId);
  }

  async remove(ownerId: number, scriptId: string): Promise<void> {
    await this.requireOwned(ownerId, scriptId);
    await this.prisma.script.delete({ where: { id: scriptId } });
  }

  async messages(
    ownerId: number,
    scriptId: string,
  ): Promise<ScriptMessageView[]> {
    await this.requireOwned(ownerId, scriptId);
    const rows = await this.prisma.scriptMessage.findMany({
      where: { scriptId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toMessageView);
  }

  async markdown(ownerId: number, scriptId: string): Promise<string> {
    const row = await this.requireOwned(ownerId, scriptId);
    const brief = await this.briefOf(ownerId, row.researchId);
    return scriptToMarkdown({
      title: row.title,
      blocks: parseScriptBlocks(row.blocks),
      facts: brief?.facts ?? [],
      publish: parseScriptPublish(row.publish),
    });
  }

  private async requireResearch(ownerId: number, researchId: string) {
    const research = await this.prisma.research.findFirst({
      where: { id: researchId, ownerId },
    });
    if (!research) throw new NotFoundException('Research not found.');
    return research;
  }

  private tone(value: string | undefined): string {
    if (value === undefined) return 'didactico';
    if (!isScriptDraftTone(value))
      throw new BadRequestException(`Unknown tone: ${value}.`);
    return value;
  }

  private duration(value: number | undefined): number {
    if (value === undefined) return 45;
    if (value < MIN_DURATION_SECONDS || value > MAX_DURATION_SECONDS) {
      throw new BadRequestException(
        `The duration must be between ${MIN_DURATION_SECONDS} and ${MAX_DURATION_SECONDS} seconds.`,
      );
    }
    return Math.round(value);
  }
}

/** Facts the research did not flag as unsupported: what a first draft may use. */
export function defaultFactIds(brief: ResearchBrief | null): string[] {
  return (brief?.facts ?? [])
    .filter(fact => fact.verdict !== 'unsupported')
    .map(fact => fact.id);
}
