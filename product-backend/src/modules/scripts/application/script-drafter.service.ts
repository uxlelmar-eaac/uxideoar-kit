import { BadGatewayException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import {
  WORDS_PER_MINUTE,
  type ScriptDraftNotice,
} from '../../render/domain/script-draft';
import { describeEngine } from '../../research/application/research-synthesis.service';
import {
  RunProgress,
  type ProgressHandle,
} from '../../research/application/run-progress';
import { StyleCatalogService } from '../../styles/application/style-catalog.service';
import {
  blockKindTitle,
  parseScriptBlocks,
  toNarration,
  type ScriptBlock,
} from '../domain/script-blocks';
import {
  buildDraftBlocksPrompt,
  parseModelBlocks,
  type ScriptBriefContext,
} from '../domain/script-prompts';
import { reviewScript } from '../domain/script-review';
import { saveScriptSnapshot } from './script-snapshot';
import { ScriptsService } from './scripts.service';
import { factIdsOf, toneOf, type ScriptDetailView } from './script.view';
import {
  MAX_ERROR_CHARS,
  loadResearch,
  messageOf,
  selectedFacts,
  styleExtraFor,
} from './script-writing';

const TONE_LABEL: Record<ReturnType<typeof toneOf>, string> = {
  didactico: 'didáctico',
  cercano: 'cercano',
  directo: 'directo',
};

/**
 * The full AI draft of a script. It runs inside the request and logs every
 * step in `scripts.progress`, which the workshop polls while `WRITING`.
 */
@Injectable()
export class ScriptDrafterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scripts: ScriptsService,
    private readonly engine: ScriptDraftService,
    private readonly styles: StyleCatalogService,
  ) {}

  /** Writes every block from the research (or the title alone) and keeps the old text as a version. */
  async draft(
    ownerId: number,
    scriptId: string,
  ): Promise<ScriptDetailView & { notice: ScriptDraftNotice | null }> {
    const row = await this.scripts.requireOwned(ownerId, scriptId);
    const { brief, question } = await loadResearch(this.scripts, ownerId, row);
    const selected = selectedFacts(brief, factIdsOf(row.factIds));
    const angle = brief?.angles.find(item => item.id === row.angleId) ?? null;
    const context: ScriptBriefContext | null = brief
      ? {
          question,
          summary: brief.summary,
          angle: angle ? { hook: angle.hook, pitch: angle.pitch } : null,
          facts: selected,
          risks: brief.risks,
        }
      : null;
    await this.prisma.script.update({
      where: { id: scriptId },
      data: { status: 'WRITING', lastError: null, progress: [] },
    });
    const progress = new RunProgress(
      steps =>
        this.prisma.script.update({
          where: { id: scriptId },
          data: { progress: steps as unknown as Prisma.InputJsonValue },
        }),
      `script ${scriptId}`,
    );
    const previous = parseScriptBlocks(row.blocks);
    try {
      if (brief) {
        progress.note(
          `Leyendo la investigación «${question.slice(0, 120)}»`,
          [
            angle ? `Ángulo: ${angle.hook}` : 'Sin ángulo elegido',
            `${selected.length} de ${brief.facts.length} hechos elegidos`,
            brief.risks.length > 0
              ? `${brief.risks.length} riesgos a cuidar`
              : null,
          ]
            .filter(Boolean)
            .join(' · '),
        );
      } else {
        progress.note(
          'Sin investigación: escribiendo solo desde el título',
          row.title,
        );
      }
      const words = Math.round((row.durationSeconds * WORDS_PER_MINUTE) / 60);
      const styleSystemExtra = await styleExtraFor(this.styles, row, ownerId);
      progress.note(
        `Plan: tono ${TONE_LABEL[toneOf(row.tone)]}, ${row.durationSeconds} s (unas ${words} palabras)`,
        [
          'gancho, desarrollo y cierre',
          selected.length > 0 ? 'cada dato cita su hecho' : null,
          styleSystemExtra ? 'con el estilo del video' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      );
      let writing: ProgressHandle | null = null;
      const { text, notice } = await this.engine.complete(
        buildDraftBlocksPrompt({
          title: row.title,
          tone: toneOf(row.tone),
          durationSeconds: row.durationSeconds,
          styleId: row.styleId,
          styleSystemExtra,
          brief: context,
        }),
        { id: ownerId },
        {
          attempt: (model, baseUrl) => {
            writing = progress.step(
              `Escribiendo el guion con ${describeEngine(model, baseUrl)}`,
            );
          },
          failed: reason => writing?.fail(reason.slice(0, 300)),
        },
      );
      (writing as ProgressHandle | null)?.done(
        `Respuesta de ${text.length.toLocaleString('es')} caracteres${
          notice === 'subscription_fallback'
            ? ' (con tu llave de API: la suscripción falló)'
            : ''
        }`,
      );
      const blocks = parseModelBlocks(
        text,
        selected.map(fact => fact.id),
      );
      if (!toNarration(blocks))
        throw new BadGatewayException('El motor devolvió un guion vacío.');
      const cited = new Set(blocks.flatMap(block => block.factIds)).size;
      progress.note(
        `Armando ${blocks.length} bloques`,
        [
          describeKinds(blocks),
          selected.length > 0
            ? `${cited} de ${selected.length} hechos citados`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
      );
      const review = reviewScript(blocks, {
        durationSeconds: row.durationSeconds,
        facts: brief?.facts ?? [],
      });
      const warnings = review.issues.filter(
        issue => issue.severity !== 'info',
      ).length;
      progress.note(
        `Revisión: ${review.estimatedSeconds} s de ${row.durationSeconds} s, ${review.wordCount} palabras`,
        warnings === 0
          ? 'Sin avisos'
          : `${warnings} ${warnings === 1 ? 'aviso' : 'avisos'} en la vista Revisión`,
      );
      if (toNarration(previous)) {
        progress.note('Guardando el texto anterior como versión');
      }
      await saveScriptSnapshot(this.prisma, scriptId, previous, {
        origin: 'draft',
        label: 'Antes de escribir con IA',
      });
      progress.note('Guion listo');
      await progress.flush();
      await this.prisma.script.update({
        where: { id: scriptId },
        data: {
          blocks: blocks,
          status: 'READY',
          lastError: null,
        },
      });
      return { ...(await this.scripts.get(ownerId, scriptId)), notice };
    } catch (error) {
      const message = messageOf(error).slice(0, MAX_ERROR_CHARS);
      progress.note('La escritura se detuvo', message);
      await progress.flush();
      await this.prisma.script.update({
        where: { id: scriptId },
        data: {
          status: toNarration(previous) ? 'READY' : 'FAILED',
          lastError: message,
        },
      });
      throw error;
    }
  }
}

/** "Gancho, 3 × desarrollo, Cierre". */
function describeKinds(blocks: readonly ScriptBlock[]): string {
  const counts = new Map<ScriptBlock['kind'], number>();
  for (const block of blocks)
    counts.set(block.kind, (counts.get(block.kind) ?? 0) + 1);
  return [...counts]
    .map(([kind, count]) =>
      count === 1
        ? blockKindTitle(kind)
        : `${count} × ${blockKindTitle(kind).toLowerCase()}`,
    )
    .join(', ');
}
