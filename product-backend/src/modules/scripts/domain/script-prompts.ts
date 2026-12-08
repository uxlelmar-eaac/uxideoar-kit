import { z } from 'zod';
import {
  TONE_INSTRUCTION,
  normalizeScriptDraft,
  targetWordCount,
  type ScriptDraftTone,
  type ScriptPrompt,
} from '../../render/domain/script-draft';
import { extractJsonObject } from '../../research/domain/research-brief';
import {
  MAX_BLOCKS,
  MAX_BLOCK_CHARS,
  SCRIPT_BLOCK_KINDS,
  blocksFromNarration,
  parseScriptPublish,
  toNarration,
  type ScriptBlock,
  type ScriptPublish,
} from './script-blocks';

/** A brief fact as the script sees it: numbered F1, F2… in the order given. */
export interface PromptFact {
  readonly id: string;
  readonly text: string;
}

export interface ScriptBriefContext {
  readonly question: string;
  readonly summary: string;
  readonly angle: { hook: string; pitch: string } | null;
  readonly facts: readonly PromptFact[];
  readonly risks: readonly string[];
}

export const SYSTEM_BASE =
  'Eres guionista de videos cortos en español neutro de México. ' +
  'Escribes para ser narrado: frases completas, ritmo oral, sin markdown ni acotaciones.';

export const factLines = (facts: readonly PromptFact[]): string =>
  facts.map((fact, index) => `F${index + 1}. ${fact.text}`).join('\n');

export const numberedBlocks = (blocks: readonly ScriptBlock[]): string =>
  blocks
    .map(
      (block, index) => `[${index + 1}] (${block.kind}) ${block.text.trim()}`,
    )
    .join('\n');

export interface DraftBlocksInput {
  readonly title: string;
  readonly tone: ScriptDraftTone;
  readonly durationSeconds: number;
  readonly styleId?: string | null;
  readonly styleSystemExtra?: string;
  readonly brief: ScriptBriefContext | null;
}

/** Whole script from the research: hook, body blocks and a closing, each citing its facts. */
export function buildDraftBlocksPrompt(input: DraftBlocksInput): ScriptPrompt {
  const words = targetWordCount(input.durationSeconds);
  const brief = input.brief;
  const research = brief
    ? [
        `Pregunta investigada: ${brief.question}`,
        brief.summary ? `Resumen: ${brief.summary}` : '',
        brief.angle
          ? `Ángulo elegido: ${brief.angle.hook}${brief.angle.pitch ? ` — ${brief.angle.pitch}` : ''}`
          : '',
        brief.facts.length
          ? `Hechos que puedes usar (cita sus números):\n${factLines(brief.facts)}`
          : '',
        brief.risks.length ? `Cuidado con: ${brief.risks.join('; ')}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';
  return {
    system:
      `${SYSTEM_BASE} Respondes solo con un objeto JSON.` +
      (input.styleSystemExtra ? ` ${input.styleSystemExtra}` : ''),
    user:
      `Tema: ${input.title}\n` +
      `Duración objetivo: ${input.durationSeconds} segundos (unas ${words} palabras en total).\n` +
      `Tono: ${TONE_INSTRUCTION[input.tone]}\n` +
      (input.styleId ? `Estilo: ${input.styleId}\n` : '') +
      (research
        ? `${research}\nUsa solo estos datos; no inventes cifras ni nombres.\n`
        : '') +
      'Divide el guion en bloques: un "hook" que atrape en la primera frase, ' +
      'de dos a cinco "body" con una idea cada uno y un "cta" que invite a seguir viendo.\n' +
      'Formato: {"blocks":[{"kind":"hook","text":"...","facts":[1]}]} ' +
      'donde "facts" son los números F de los hechos que usa ese bloque.',
  };
}

const modelBlocksSchema = z.object({
  blocks: z
    .array(
      z.object({
        kind: z.string().default('body'),
        text: z.string().default(''),
        facts: z.array(z.coerce.number()).default([]),
      }),
    )
    .default([]),
});

const asKind = (kind: string): ScriptBlock['kind'] =>
  (SCRIPT_BLOCK_KINDS as readonly string[]).includes(kind)
    ? (kind as ScriptBlock['kind'])
    : 'body';

/**
 * Model answer -> blocks. Fact numbers outside the list are dropped. An answer
 * that is not JSON still becomes a script, split by paragraphs.
 */
export function parseModelBlocks(
  raw: string,
  factIdsInOrder: readonly string[],
): ScriptBlock[] {
  const parsed = modelBlocksSchema.safeParse(extractJsonObject(raw));
  if (parsed.success && parsed.data.blocks.some(block => block.text.trim())) {
    return parsed.data.blocks
      .filter(block => block.text.trim())
      .slice(0, MAX_BLOCKS)
      .map((block, index) => ({
        id: `b${index + 1}`,
        kind: asKind(block.kind),
        text: normalizeScriptDraft(block.text).slice(0, MAX_BLOCK_CHARS),
        factIds: [
          ...new Set(
            block.facts
              .map(n => factIdsInOrder[n - 1])
              .filter((id): id is string => Boolean(id)),
          ),
        ],
      }));
  }
  return blocksFromNarration(normalizeScriptDraft(raw));
}

export const REWRITE_OPS = [
  'shorten',
  'lengthen',
  'tone',
  'simplify',
  'hook',
] as const;
export type RewriteOp = (typeof REWRITE_OPS)[number];

const REWRITE_INSTRUCTION: Record<RewriteOp, string> = {
  shorten:
    'Hazlo más corto (alrededor de la mitad) sin perder el dato principal.',
  lengthen:
    'Desarróllalo un poco más (alrededor de la mitad más) con un ejemplo o detalle concreto.',
  tone: 'Reescríbelo con el tono pedido.',
  simplify:
    'Simplifícalo: palabras comunes, frases cortas, una idea por frase.',
  hook: 'Conviértelo en un gancho que atrape en los primeros segundos: pregunta, contraste o dato sorprendente.',
};

export interface RewriteInput {
  readonly op: RewriteOp;
  readonly tone: ScriptDraftTone;
  readonly block: ScriptBlock;
  /** Part of the block to rewrite; the rest stays as written. */
  readonly selection?: string;
  readonly blocks: readonly ScriptBlock[];
  readonly facts: readonly PromptFact[];
  readonly styleSystemExtra?: string;
}

export function buildRewritePrompt(input: RewriteInput): ScriptPrompt {
  const target = input.selection?.trim() || input.block.text.trim();
  return {
    system:
      `${SYSTEM_BASE} Respondes únicamente con el texto reescrito.` +
      (input.styleSystemExtra ? ` ${input.styleSystemExtra}` : ''),
    user:
      `Guion completo, para contexto:\n${toNarration(input.blocks)}\n\n` +
      (input.facts.length
        ? `Hechos permitidos:\n${factLines(input.facts)}\n\n`
        : '') +
      `Tono: ${TONE_INSTRUCTION[input.tone]}\n` +
      `Instrucción: ${REWRITE_INSTRUCTION[input.op]}\n` +
      `Texto a reescribir:\n${target}`,
  };
}

/** The rewritten text, merged back in place of the selection when there was one. */
export function applyRewrite(
  block: ScriptBlock,
  raw: string,
  selection?: string,
): string {
  const rewritten = normalizeScriptDraft(raw).replace(/\n{2,}/g, ' ');
  const part = selection?.trim();
  if (part && block.text.includes(part)) {
    return block.text.replace(part, rewritten).slice(0, MAX_BLOCK_CHARS);
  }
  return rewritten.slice(0, MAX_BLOCK_CHARS);
}

export function buildPublishPrompt(input: {
  title: string;
  blocks: readonly ScriptBlock[];
}): ScriptPrompt {
  return {
    system:
      'Eres editor de redes para videos cortos en español de México. Respondes solo con un objeto JSON.',
    user:
      `Tema: ${input.title}\nGuion:\n${toNarration(input.blocks)}\n\n` +
      'Escribe un título de máximo 70 caracteres que despierte curiosidad sin engañar, ' +
      'una descripción de dos o tres frases y de 3 a 8 hashtags relevantes.\n' +
      'Formato: {"title":"...","description":"...","hashtags":["#..."]}',
  };
}

export function parsePublish(raw: string): ScriptPublish | null {
  const publish = parseScriptPublish(extractJsonObject(raw));
  return publish && (publish.title || publish.description) ? publish : null;
}

export interface ChatTurn {
  readonly role: string;
  readonly content: string;
}

export function buildChatPrompt(input: {
  blocks: readonly ScriptBlock[];
  facts: readonly PromptFact[];
  tone: ScriptDraftTone;
  history: readonly ChatTurn[];
  message: string;
}): ScriptPrompt {
  const history = input.history
    .slice(-8)
    .map(
      turn =>
        `${turn.role === 'user' ? 'Usuario' : 'Guionista'}: ${turn.content}`,
    )
    .join('\n');
  return {
    system: `${SYSTEM_BASE} Ayudas a mejorar un guion ya escrito. Respondes solo con un objeto JSON.`,
    user:
      `Guion por bloques:\n${numberedBlocks(input.blocks)}\n\n` +
      (input.facts.length
        ? `Hechos permitidos:\n${factLines(input.facts)}\n\n`
        : '') +
      `Tono: ${TONE_INSTRUCTION[input.tone]}\n` +
      (history ? `Conversación previa:\n${history}\n\n` : '') +
      `Pedido: ${input.message}\n\n` +
      'Responde breve y, si el pedido cambia el guion, propone el texto nuevo de cada bloque que cambie.\n' +
      'Formato: {"reply":"...","changes":[{"block":2,"text":"..."}]}',
  };
}

export interface BlockChange {
  blockId: string;
  text: string;
}

const chatSchema = z.object({
  reply: z.string().default(''),
  changes: z
    .array(z.object({ block: z.coerce.number(), text: z.string() }))
    .default([]),
});

/** Changes point at block numbers; numbers that are not a block are dropped. */
export function parseChatAnswer(
  raw: string,
  blockIdsInOrder: readonly string[],
): { reply: string; changes: BlockChange[] } {
  const parsed = chatSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) {
    return { reply: raw.trim(), changes: [] };
  }
  const changes = parsed.data.changes
    .map(change => ({
      blockId: blockIdsInOrder[change.block - 1],
      text: normalizeScriptDraft(change.text || ' ').slice(0, MAX_BLOCK_CHARS),
    }))
    .filter((change): change is BlockChange => Boolean(change.blockId));
  return {
    reply:
      parsed.data.reply.trim() ||
      (changes.length ? 'Te propongo estos cambios.' : raw.trim()),
    changes,
  };
}

export function buildReviewPrompt(input: {
  blocks: readonly ScriptBlock[];
  facts: readonly PromptFact[];
}): ScriptPrompt {
  return {
    system:
      'Eres editor de guiones de videos cortos. Señalas problemas concretos, sin reescribir. Respondes solo con un objeto JSON.',
    user:
      `Guion por bloques:\n${numberedBlocks(input.blocks)}\n\n` +
      (input.facts.length
        ? `Hechos de la investigación:\n${factLines(input.facts)}\n\n`
        : '') +
      'Revisa: afirmaciones que no salen de los hechos, saltos de lógica, ' +
      'partes confusas al oído y si el gancho atrapa. Máximo 8 notas.\n' +
      'Formato: {"notes":[{"block":1,"note":"..."}]}',
  };
}

export interface ReviewNote {
  blockId: string | null;
  note: string;
}

const reviewSchema = z.object({
  notes: z
    .array(
      z.object({
        block: z.coerce.number().nullable().optional(),
        note: z.string(),
      }),
    )
    .default([]),
});

export function parseReviewNotes(
  raw: string,
  blockIdsInOrder: readonly string[],
): ReviewNote[] {
  const parsed = reviewSchema.safeParse(extractJsonObject(raw));
  if (!parsed.success) return [];
  return parsed.data.notes
    .filter(note => note.note.trim())
    .slice(0, 8)
    .map(note => ({
      blockId: note.block ? (blockIdsInOrder[note.block - 1] ?? null) : null,
      note: note.note.trim().slice(0, 600),
    }));
}
