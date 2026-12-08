import {
  estimateSeconds,
  scriptStats,
  type ScriptBlock,
} from './script-blocks';

export type ReviewSeverity = 'info' | 'warning' | 'error';

export type ReviewIssueKind =
  | 'empty_block'
  | 'duration_over'
  | 'duration_under'
  | 'block_over'
  | 'long_sentence'
  | 'filler'
  | 'unsupported_claim'
  | 'weak_fact'
  | 'missing_fact'
  | 'missing_hook'
  | 'missing_cta'
  | 'ai_note';

export interface ReviewIssue {
  id: string;
  kind: ReviewIssueKind;
  severity: ReviewSeverity;
  blockId: string | null;
  message: string;
  excerpt?: string;
}

export interface ReviewFact {
  readonly id: string;
  readonly text: string;
  readonly verdict?: 'supported' | 'unsupported' | 'disputed' | null;
}

export interface ScriptReview {
  issues: ReviewIssue[];
  wordCount: number;
  estimatedSeconds: number;
  targetSeconds: number;
  blocks: Array<{ blockId: string; seconds: number }>;
}

/** Above this many words a sentence is hard to say in one breath. */
export const LONG_SENTENCE_WORDS = 28;
const OVER_RATIO = 1.15;
const UNDER_RATIO = 0.7;
const BLOCK_OVER_RATIO = 1.2;

/** Spoken crutches that add seconds and no meaning. */
export const FILLER_WORDS = [
  'básicamente',
  'literalmente',
  'o sea',
  'digamos',
  'en realidad',
  'realmente',
  'obviamente',
  'la verdad es que',
  'como que',
  'de alguna manera',
  'cabe mencionar',
  'es importante mencionar',
] as const;

const fillerPattern = (word: string): RegExp =>
  new RegExp(
    `(^|[^\\p{L}])${word.replace(/ /g, '\\s+')}(?=$|[^\\p{L}])`,
    'giu',
  );

/** Digits, percentages or years: a claim the audience may check. */
const CLAIM_PATTERN = /\d/;

const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?…])\s+/)
    .map(sentence => sentence.trim())
    .filter(Boolean);

const excerptOf = (text: string, max = 120): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;

/**
 * Checks that need no model: length against the target, sentences too long to
 * read aloud, fillers, numbers without a cited fact and facts the research
 * itself flagged.
 */
export function reviewScript(
  blocks: readonly ScriptBlock[],
  context: { durationSeconds: number; facts: readonly ReviewFact[] },
): ScriptReview {
  const issues: ReviewIssue[] = [];
  const add = (issue: Omit<ReviewIssue, 'id'>) =>
    issues.push({ ...issue, id: `${issue.kind}-${issues.length + 1}` });
  const factById = new Map(context.facts.map(fact => [fact.id, fact]));
  const numberOf = new Map(
    context.facts.map((fact, index) => [fact.id, index + 1]),
  );
  const stats = scriptStats(blocks);
  const perBlock = blocks.map(block => ({
    blockId: block.id,
    seconds: estimateSeconds(block.text),
  }));

  if (
    blocks.length > 0 &&
    stats.estimatedSeconds > context.durationSeconds * OVER_RATIO
  ) {
    add({
      kind: 'duration_over',
      severity: 'warning',
      blockId: null,
      message: `Dura unos ${stats.estimatedSeconds} s y el objetivo es ${context.durationSeconds} s. Acorta algún bloque.`,
    });
  } else if (
    stats.wordCount > 0 &&
    stats.estimatedSeconds < context.durationSeconds * UNDER_RATIO
  ) {
    add({
      kind: 'duration_under',
      severity: 'info',
      blockId: null,
      message: `Dura unos ${stats.estimatedSeconds} s; quedan ${context.durationSeconds - stats.estimatedSeconds} s libres para el objetivo.`,
    });
  }
  if (blocks.length > 0 && blocks[0].kind !== 'hook') {
    add({
      kind: 'missing_hook',
      severity: 'info',
      blockId: blocks[0].id,
      message:
        'El guion no abre con un gancho: los primeros segundos deciden si se queda la audiencia.',
    });
  }
  if (blocks.length > 1 && !blocks.some(block => block.kind === 'cta')) {
    add({
      kind: 'missing_cta',
      severity: 'info',
      blockId: blocks[blocks.length - 1].id,
      message: 'No hay un cierre que invite a seguir viendo.',
    });
  }

  blocks.forEach((block, index) => {
    const text = block.text.trim();
    if (!text) {
      add({
        kind: 'empty_block',
        severity: 'error',
        blockId: block.id,
        message: 'Este bloque está vacío.',
      });
      return;
    }
    const seconds = perBlock[index].seconds;
    if (
      block.targetSeconds &&
      seconds > block.targetSeconds * BLOCK_OVER_RATIO
    ) {
      add({
        kind: 'block_over',
        severity: 'warning',
        blockId: block.id,
        message: `Este bloque dura unos ${seconds} s y le diste ${block.targetSeconds} s.`,
      });
    }
    for (const sentence of sentencesOf(text)) {
      const words = sentence.split(/\s+/).filter(Boolean).length;
      if (words > LONG_SENTENCE_WORDS) {
        add({
          kind: 'long_sentence',
          severity: 'warning',
          blockId: block.id,
          message: `Frase de ${words} palabras: difícil de decir de corrido.`,
          excerpt: excerptOf(sentence),
        });
      }
    }
    for (const word of FILLER_WORDS) {
      const hits = text.match(fillerPattern(word))?.length ?? 0;
      if (hits > 0) {
        add({
          kind: 'filler',
          severity: 'info',
          blockId: block.id,
          message: `«${word}»${hits > 1 ? ` ×${hits}` : ''} no aporta; puedes quitarlo.`,
        });
      }
    }
    if (
      CLAIM_PATTERN.test(text) &&
      block.factIds.length === 0 &&
      context.facts.length > 0
    ) {
      add({
        kind: 'unsupported_claim',
        severity: 'warning',
        blockId: block.id,
        message: 'Tiene cifras pero no cita ningún hecho de la investigación.',
      });
    }
    for (const factId of block.factIds) {
      const fact = factById.get(factId);
      if (!fact) {
        add({
          kind: 'missing_fact',
          severity: 'info',
          blockId: block.id,
          message: 'Cita un hecho que ya no está en la investigación.',
        });
      } else if (
        fact.verdict === 'unsupported' ||
        fact.verdict === 'disputed'
      ) {
        add({
          kind: 'weak_fact',
          severity: fact.verdict === 'unsupported' ? 'error' : 'warning',
          blockId: block.id,
          message: `F${numberOf.get(factId)} está ${fact.verdict === 'unsupported' ? 'sin respaldo' : 'en disputa'} según la verificación de la investigación.`,
          excerpt: excerptOf(fact.text),
        });
      }
    }
  });

  return {
    issues,
    wordCount: stats.wordCount,
    estimatedSeconds: stats.estimatedSeconds,
    targetSeconds: context.durationSeconds,
    blocks: perBlock,
  };
}
