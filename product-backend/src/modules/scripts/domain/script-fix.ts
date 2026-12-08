import type { ScriptPrompt } from '../../render/domain/script-draft';
import type { ScriptBlock } from './script-blocks';
import type { ReviewIssue } from './script-review';
import {
  SYSTEM_BASE,
  factLines,
  numberedBlocks,
  type PromptFact,
  type ReviewNote,
} from './script-prompts';

/** One problem to fix, pointing at a block number (1-based) or at the whole script. */
export interface FixProblem {
  readonly blockNumber: number | null;
  readonly text: string;
}

/**
 * Model notes plus the local warnings that live in one block (duration and
 * missing-block warnings are not something a block rewrite can fix).
 */
export function collectFixProblems(
  blocks: readonly ScriptBlock[],
  aiNotes: readonly ReviewNote[],
  issues: readonly ReviewIssue[],
): FixProblem[] {
  const numberOf = (blockId: string | null): number | null => {
    const index = blockId
      ? blocks.findIndex(block => block.id === blockId)
      : -1;
    return index < 0 ? null : index + 1;
  };
  return [
    ...aiNotes.map(note => ({
      blockNumber: numberOf(note.blockId),
      text: note.note,
    })),
    ...issues
      .filter(
        issue =>
          issue.severity !== 'info' &&
          issue.kind !== 'ai_note' &&
          issue.blockId,
      )
      .map(issue => ({
        blockNumber: numberOf(issue.blockId),
        text: issue.message,
      }))
      .filter(problem => problem.blockNumber !== null),
  ];
}

/** Rewrites only the blocks that have problems; the answer reuses the chat change format. */
export function buildFixPrompt(input: {
  blocks: readonly ScriptBlock[];
  facts: readonly PromptFact[];
  problems: readonly FixProblem[];
  styleSystemExtra?: string;
}): ScriptPrompt {
  const problemLines = input.problems
    .map(problem =>
      problem.blockNumber
        ? `- Bloque ${problem.blockNumber}: ${problem.text}`
        : `- Todo el guion: ${problem.text}`,
    )
    .join('\n');
  return {
    system:
      `${SYSTEM_BASE} Corriges guiones según notas de revisión. Respondes solo con un objeto JSON.` +
      (input.styleSystemExtra ? ` ${input.styleSystemExtra}` : ''),
    user:
      `Guion por bloques:\n${numberedBlocks(input.blocks)}\n\n` +
      (input.facts.length
        ? `Hechos de la investigación:\n${factLines(input.facts)}\nNo agregues datos que no estén aquí.\n\n`
        : '') +
      `Problemas encontrados en la revisión:\n${problemLines}\n\n` +
      'Reescribe solo los bloques que hace falta para resolverlos. Conserva la idea, el tono y ' +
      'una duración parecida de cada bloque; parte las frases largas y quita lo que no salga de los hechos. ' +
      'Una nota de todo el guion se resuelve en el bloque que mejor la atienda.\n' +
      'Formato: {"reply":"qué cambiaste, en una frase","changes":[{"block":1,"text":"texto completo nuevo del bloque"}]}',
  };
}
