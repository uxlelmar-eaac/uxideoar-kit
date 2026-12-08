import {
  TONE_INSTRUCTION,
  WORDS_PER_MINUTE,
  type ScriptDraftTone,
  type ScriptPrompt,
} from '../../render/domain/script-draft';
import { MAX_BLOCKS, type ScriptBlock } from './script-blocks';
import {
  SYSTEM_BASE,
  factLines,
  numberedBlocks,
  type PromptFact,
} from './script-prompts';

/** Below this gap the script already fits its target: asking the model would only pad it. */
export const MIN_EXTEND_SECONDS = 5;

export interface ExtendPromptInput {
  readonly title: string;
  readonly tone: ScriptDraftTone;
  readonly blocks: readonly ScriptBlock[];
  readonly facts: readonly PromptFact[];
  readonly currentSeconds: number;
  readonly targetSeconds: number;
  readonly styleSystemExtra?: string;
}

/** New body blocks that cover only the missing time, continuing the script without repeating it. */
export function buildExtendPrompt(input: ExtendPromptInput): ScriptPrompt {
  const missingSeconds = Math.max(
    0,
    input.targetSeconds - input.currentSeconds,
  );
  const missingWords = Math.max(
    15,
    Math.round((missingSeconds * WORDS_PER_MINUTE) / 60),
  );
  return {
    system:
      `${SYSTEM_BASE} Respondes solo con un objeto JSON.` +
      (input.styleSystemExtra ? ` ${input.styleSystemExtra}` : ''),
    user:
      `Tema: ${input.title}\n` +
      `Tono: ${TONE_INSTRUCTION[input.tone]}\n` +
      `Guion actual por bloques:\n${numberedBlocks(input.blocks)}\n\n` +
      (input.facts.length
        ? `Hechos que puedes usar (cita sus números):\n${factLines(input.facts)}\nUsa solo estos datos; no inventes cifras ni nombres.\n\n`
        : '') +
      `El guion dura unos ${input.currentSeconds} s y el objetivo es ${input.targetSeconds} s. ` +
      `Escribe bloques "body" nuevos con unas ${missingWords} palabras en total ` +
      '(una idea por bloque) que continúen el desarrollo sin repetir lo que ya dice el guion. ' +
      'Irán antes del cierre, así que no despidas el video ni repitas el gancho.\n' +
      'Formato: {"blocks":[{"kind":"body","text":"...","facts":[1]}]} ' +
      'donde "facts" son los números F de los hechos que usa ese bloque.',
  };
}

const blockNumberOf = (id: string): number =>
  Number(/^b(\d+)$/.exec(id)?.[1] ?? 0);

/**
 * Inserts the new blocks as body before the trailing closing blocks, with ids
 * that do not clash with the existing ones, up to `MAX_BLOCKS`.
 */
export function mergeExtension(
  blocks: readonly ScriptBlock[],
  added: readonly ScriptBlock[],
): ScriptBlock[] {
  let nextNumber =
    Math.max(0, ...blocks.map(block => blockNumberOf(block.id))) + 1;
  const fresh = added
    .filter(block => block.text.trim())
    .slice(0, Math.max(0, MAX_BLOCKS - blocks.length))
    .map(block => ({
      ...block,
      id: `b${nextNumber++}`,
      kind: 'body' as const,
    }));
  let insertAt = blocks.length;
  while (insertAt > 0 && blocks[insertAt - 1].kind === 'cta') insertAt -= 1;
  return [...blocks.slice(0, insertAt), ...fresh, ...blocks.slice(insertAt)];
}
