import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  creativeContext,
  guidanceLines,
  MAX_GROUNDING_SOURCES,
  sourcesBlock,
  type GroundingSource,
} from '../../creative/domain/creative-guidance';
import { findVideoTemplate } from '../../creative/domain/video-templates';
import type { ScriptDraftTone } from '../domain/script-draft';

export interface ScriptContext {
  readonly guidance: string;
  readonly tone: ScriptDraftTone;
  readonly sources: readonly GroundingSource[];
  /** Numbered block for the prompt; undefined without own sources. */
  readonly sourcesText?: string;
  /** The template's length, used when the request names none. */
  readonly durationSeconds?: number;
}

/**
 * What a project adds to its script prompt: the niche (project, else profile),
 * the per-format template and the own sources kept in its research. Projects
 * of another owner read as no context.
 */
@Injectable()
export class ScriptContextResolver {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(
    ownerId: number,
    projectId: string,
  ): Promise<ScriptContext | null> {
    const project = await this.prisma.studioProject.findFirst({
      where: { id: projectId, ownerId },
      include: { owner: { select: { vertical: true } } },
    });
    if (!project) return null;
    const sources = project.researchId
      ? (
          await this.prisma.researchSource.findMany({
            where: {
              researchId: project.researchId,
              included: true,
              status: 'READY',
            },
            orderBy: { createdAt: 'asc' },
            take: MAX_GROUNDING_SOURCES,
          })
        ).map(row => ({ title: row.title, url: row.url, text: row.text }))
      : [];
    const template = findVideoTemplate(project.templateId);
    const context = creativeContext({
      verticalId: project.vertical ?? project.owner.vertical,
      template,
      sources,
    });
    return {
      guidance: guidanceLines(context),
      tone: context.vertical.tone,
      sources: context.sources,
      ...(template ? { durationSeconds: template.durationSeconds } : {}),
      ...(context.sources.length > 0
        ? { sourcesText: sourcesBlock(context.sources) }
        : {}),
    };
  }
}
