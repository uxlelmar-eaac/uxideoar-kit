import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { isBlockedIpv4 } from '../../../common/security/outbound-fetch-url';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import {
  answerExtractively,
  buildExtractiveBrief,
  checkFactsExtractively,
} from '../domain/extractive-brief';
import {
  parseModelBrief,
  parseResearchBrief,
  type BriefEngine,
  type ResearchBrief,
} from '../domain/research-brief';
import {
  applyFactCheck,
  buildAskPrompt,
  buildBriefPrompt,
  buildFactCheckPrompt,
  citedSourceIds,
  type PromptSource,
} from '../domain/research-prompts';
import { ResearchSearchService } from './research-search.service';
import { ResearchSourcesService } from './research-sources.service';
import { ResearchService } from './research.service';
import { RunProgress, type ProgressHandle } from './run-progress';
import {
  toMessageView,
  type ResearchDetailView,
  type ResearchMessageView,
} from './research.view';

/** Sources pulled in automatically when a research only has its question. */
const AUTO_SEARCH_SOURCES = 5;

/** A model on the user's own machine or network, as opposed to a hosted provider. */
export function isLocalModelUrl(baseUrl: string): boolean {
  try {
    const host = new URL(baseUrl).hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, '');
    return (
      host === 'localhost' ||
      host.endsWith('.local') ||
      host === '::1' ||
      isBlockedIpv4(host)
    );
  } catch {
    return false;
  }
}

const hostOf = (baseUrl: string): string => {
  try {
    return new URL(baseUrl).hostname.replace(/^(www|api)\./, '');
  } catch {
    return baseUrl;
  }
};

/** "gpt-4o (openai.com)" or "llama3 (modelo local)" for the live progress. */
export const describeEngine = (model: string, baseUrl: string): string =>
  `${model} (${isLocalModelUrl(baseUrl) ? 'modelo local' : hostOf(baseUrl)})`;

const engineOf = (baseUrl: string): BriefEngine =>
  isLocalModelUrl(baseUrl) ? 'local-llm' : 'llm';

/**
 * Research, fact-check and Q&A. Each one tries the user's model first (a hosted
 * key or their own local model) and falls back to plain extraction, so the
 * workshop works without any key.
 */
@Injectable()
export class ResearchSynthesisService {
  private readonly logger = new Logger(ResearchSynthesisService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly research: ResearchService,
    private readonly sources: ResearchSourcesService,
    private readonly search: ResearchSearchService,
    private readonly scripts: ScriptDraftService,
  ) {}

  async run(ownerId: number, researchId: string): Promise<ResearchDetailView> {
    const row = await this.research.requireOwned(ownerId, researchId);
    await this.prisma.research.update({
      where: { id: researchId },
      data: { status: 'RUNNING', lastError: null, progress: [] },
    });
    const progress = RunProgress.forResearch(this.prisma, researchId);
    try {
      const included = await this.includedCount(researchId);
      if (included === 0) {
        const searching = progress.step(
          `Buscando en la web: «${row.question.slice(0, 120)}»`,
        );
        const { engine, hits } = await this.search
          .search(ownerId, { query: row.question, limit: AUTO_SEARCH_SOURCES })
          .catch((error: Error) => {
            searching.fail(error.message);
            throw error;
          });
        const picked = hits.slice(0, AUTO_SEARCH_SOURCES);
        searching.done(
          picked.length > 0
            ? `${picked.length} resultados (${engine}): ${picked.map(hit => hit.title).join(' · ')}`
            : 'Sin resultados',
        );
        await this.sources.addSearchHits(ownerId, researchId, picked, progress);
      } else {
        progress.note(`Usando tus ${included} fuentes incluidas`);
      }
      await this.sources.fetchPending(researchId, progress);
      const material = await this.readySources(researchId);
      if (material.length === 0) {
        throw new BadRequestException(
          'No source has readable text yet. Add a link, a file or a note.',
        );
      }
      const chars = material.reduce((sum, item) => sum + item.text.length, 0);
      progress.note(
        `Material listo: ${material.length} fuentes con texto`,
        `${chars.toLocaleString('es')} caracteres en total`,
      );
      const brief = await this.synthesize(
        ownerId,
        row.question,
        material,
        progress,
      );
      progress.note(
        'Brief listo',
        `${brief.facts.length} hechos, ${brief.angles.length} ángulos, ${brief.risks.length} riesgos`,
      );
      await progress.flush();
      const keepAngle = brief.angles.some(
        angle => angle.id === row.chosenAngleId,
      );
      await this.prisma.research.update({
        where: { id: researchId },
        data: {
          brief: brief,
          status: 'READY',
          chosenAngleId: keepAngle ? row.chosenAngleId : null,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Research failed.';
      progress.note('La investigación se detuvo', message);
      await progress.flush();
      await this.prisma.research.update({
        where: { id: researchId },
        data: { status: 'FAILED', lastError: message.slice(0, 500) },
      });
      throw error;
    }
    return this.research.get(ownerId, researchId);
  }

  async factCheck(
    ownerId: number,
    researchId: string,
  ): Promise<ResearchDetailView> {
    const row = await this.research.requireOwned(ownerId, researchId);
    const brief = parseResearchBrief(row.brief);
    if (!brief || brief.facts.length === 0)
      throw new BadRequestException('There are no facts to check yet.');
    const material = await this.readySources(researchId);
    const ids = material.map(source => source.id);
    const answer = await this.scripts.completeResearch(
      buildFactCheckPrompt({ facts: brief.facts, sources: material }),
      {
        id: ownerId,
      },
    );
    const facts =
      (answer && applyFactCheck(answer.text, brief.facts, ids)) ??
      checkFactsExtractively(brief.facts, material);
    const checked: ResearchBrief = { ...brief, facts };
    await this.prisma.research.update({
      where: { id: researchId },
      data: { brief: checked },
    });
    return this.research.get(ownerId, researchId);
  }

  async ask(
    ownerId: number,
    researchId: string,
    question: string,
  ): Promise<{ question: ResearchMessageView; answer: ResearchMessageView }> {
    await this.research.requireOwned(ownerId, researchId);
    const asked = question.trim();
    if (!asked) throw new BadRequestException('Write a question.');
    const material = await this.readySources(researchId);
    if (material.length === 0)
      throw new BadRequestException('Add sources with text before asking.');
    const history = await this.prisma.researchMessage.findMany({
      where: { researchId },
      orderBy: { createdAt: 'asc' },
      select: { role: true, content: true },
    });
    const userMessage = await this.prisma.researchMessage.create({
      data: { researchId, role: 'user', content: asked },
    });
    const ids = material.map(source => source.id);
    const modelAnswer = await this.scripts.completeResearch(
      buildAskPrompt({ question: asked, history, sources: material }),
      { id: ownerId },
    );
    const reply = modelAnswer
      ? {
          content: modelAnswer.text,
          citations: citedSourceIds(modelAnswer.text, ids),
        }
      : answerExtractively(asked, material);
    const assistantMessage = await this.prisma.researchMessage.create({
      data: {
        researchId,
        role: 'assistant',
        content: reply.content,
        citations: reply.citations,
      },
    });
    return {
      question: toMessageView(userMessage),
      answer: toMessageView(assistantMessage),
    };
  }

  private async synthesize(
    ownerId: number,
    question: string,
    material: PromptSource[],
    progress: RunProgress,
  ): Promise<ResearchBrief> {
    const generatedAt = new Date().toISOString();
    let writing: ProgressHandle | null = null;
    const answer = await this.scripts.completeResearch(
      buildBriefPrompt({ question, sources: material }),
      { id: ownerId },
      {
        attempt: (model, baseUrl) => {
          writing = progress.step(
            `Escribiendo el brief con ${describeEngine(model, baseUrl)}`,
          );
        },
        failed: reason => writing?.fail(reason.slice(0, 300)),
      },
    );
    const step = writing as ProgressHandle | null;
    if (answer) {
      const content = parseModelBrief(
        answer.text,
        material.map(source => source.id),
      );
      if (content) {
        step?.done(
          `Respuesta de ${answer.text.length.toLocaleString('es')} caracteres`,
        );
        return { ...content, engine: engineOf(answer.baseUrl), generatedAt };
      }
      step?.fail('La respuesta no era un brief válido');
      this.logger.warn(
        `Model brief for user ${ownerId} was not valid JSON; using extraction.`,
      );
    }
    progress.note(
      step
        ? 'Armando el brief por extracción con tus fuentes'
        : 'Sin modelo de IA conectado: armando el brief por extracción',
    );
    return {
      ...buildExtractiveBrief(question, material),
      engine: 'extractive',
      generatedAt,
    };
  }

  private includedCount(researchId: string): Promise<number> {
    return this.prisma.researchSource.count({
      where: { researchId, included: true },
    });
  }

  private async readySources(researchId: string): Promise<PromptSource[]> {
    const rows = await this.prisma.researchSource.findMany({
      where: { researchId, included: true, status: 'READY' },
      orderBy: { createdAt: 'asc' },
      select: { id: true, title: true, url: true, text: true },
    });
    return rows.filter(row => row.text.trim().length > 0);
  }
}
