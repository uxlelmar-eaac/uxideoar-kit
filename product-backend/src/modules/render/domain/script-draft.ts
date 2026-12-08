/**
 * Script drafting rules: what a request must satisfy, what we ask the model,
 * and how its answer becomes a script the renderer can wrap into frames.
 */

import { CITATION_INSTRUCTION } from '../../creative/domain/creative-guidance';

export type ScriptDraftTone = 'didactico' | 'cercano' | 'directo';

export interface ScriptDraftRequest {
  topic: string;
  tone?: ScriptDraftTone;
  durationSeconds?: number;
  /** Thematic style card: changes the script system prompt. */
  styleId?: string;
  /** Research notes (previous project or uploaded file) the script must rely on. */
  research?: string;
  /** Studio project: its niche, template and own sources shape the prompt. */
  projectId?: string;
}

/** `subscription_fallback`: the subscription failed and an API key wrote it. */
export type ScriptDraftNotice = 'subscription_fallback';

export interface ScriptDraft {
  scriptText: string;
  wordCount: number;
  estimatedSeconds: number;
  tone: ScriptDraftTone;
  notice?: ScriptDraftNotice;
  /** Own sources the script cites as `[n]`. */
  citations?: readonly { n: number; title: string; url: string | null }[];
}

export interface ScriptPrompt {
  system: string;
  user: string;
}

export const MIN_TOPIC_LENGTH = 3;
export const MAX_TOPIC_LENGTH = 400;
export const MAX_RESEARCH_LENGTH = 12_000;
/** Ten seconds: the shortest promo or bumper a reel or ad slot takes. */
export const MIN_DURATION_SECONDS = 10;
export const MAX_DURATION_SECONDS = 300;
export const DEFAULT_DURATION_SECONDS = 45;
export const DEFAULT_TONE: ScriptDraftTone = 'didactico';
export const WORDS_PER_MINUTE = 150;
export const MAX_SCRIPT_LENGTH = 20_000;

const TONES: ScriptDraftTone[] = ['didactico', 'cercano', 'directo'];

export const TONE_INSTRUCTION: Record<ScriptDraftTone, string> = {
  didactico:
    'Explica paso a paso, con un ejemplo concreto y sin jerga técnica.',
  cercano:
    'Habla en segunda persona, con ejemplos cotidianos y tono conversacional.',
  directo: 'Ve al punto: frases cortas, sin adornos ni muletillas.',
};

/** Rejects requests the studio cannot turn into a useful script. */
export class ScriptDraftRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ScriptDraftRuleViolationError';
  }
}

export function isScriptDraftTone(value: unknown): value is ScriptDraftTone {
  return typeof value === 'string' && TONES.includes(value as ScriptDraftTone);
}

/** How many words fit in the requested duration, at narration speed. */
export function targetWordCount(durationSeconds: number): number {
  return Math.max(10, Math.round((durationSeconds / 60) * WORDS_PER_MINUTE));
}

export interface NormalizedScriptDraftRequest {
  topic: string;
  tone: ScriptDraftTone;
  durationSeconds: number;
  styleId?: string;
  /** Extra system instructions from the style skill. */
  styleSystemExtra?: string;
  research?: string;
  /** Audience, structure, pacing and closing call of the project niche and template. */
  guidance?: string;
  /** Numbered own sources; the script cites them as `[n]`. */
  sources?: string;
}

/** Validates the request and returns it normalized (trimmed, defaults applied). */
export function assertScriptDraftRequest(
  request: ScriptDraftRequest,
): NormalizedScriptDraftRequest {
  const topic = (request.topic ?? '').trim();
  if (topic.length < MIN_TOPIC_LENGTH) {
    throw new ScriptDraftRuleViolationError(
      'topic_too_short',
      `El tema necesita al menos ${MIN_TOPIC_LENGTH} caracteres.`,
    );
  }
  if (topic.length > MAX_TOPIC_LENGTH) {
    throw new ScriptDraftRuleViolationError(
      'topic_too_long',
      `El tema no puede pasar de ${MAX_TOPIC_LENGTH} caracteres.`,
    );
  }

  const tone = request.tone ?? DEFAULT_TONE;
  if (!isScriptDraftTone(tone)) {
    throw new ScriptDraftRuleViolationError(
      'tone_unknown',
      `Tono desconocido: ${String(tone)}.`,
    );
  }

  const duration = request.durationSeconds ?? DEFAULT_DURATION_SECONDS;
  if (duration < MIN_DURATION_SECONDS || duration > MAX_DURATION_SECONDS) {
    throw new ScriptDraftRuleViolationError(
      'duration_out_of_range',
      `La duración debe estar entre ${MIN_DURATION_SECONDS} y ${MAX_DURATION_SECONDS} segundos.`,
    );
  }

  const styleId = request.styleId?.trim() || undefined;
  const research = request.research?.trim() || undefined;
  if (research && research.length > MAX_RESEARCH_LENGTH) {
    throw new ScriptDraftRuleViolationError(
      'research_too_long',
      `La investigación no puede pasar de ${MAX_RESEARCH_LENGTH} caracteres.`,
    );
  }
  return { topic, tone, durationSeconds: duration, styleId, ...(research ? { research } : {}) };
}

/** The instruction pair sent to the model. Plain text out, no markdown. */
export function buildScriptPrompt(
  request: NormalizedScriptDraftRequest,
): ScriptPrompt {
  const words = targetWordCount(request.durationSeconds);
  const styleBit = request.styleSystemExtra
    ? ` ${request.styleSystemExtra}`
    : '';
  return {
    system:
      'Eres guionista de videos cortos en español neutro de México. ' +
      'Escribes solo el guion narrado: sin títulos, sin acotaciones, sin listas, ' +
      'sin markdown y sin numerar escenas. Frases completas, ritmo oral.' +
      styleBit,
    user:
      `Tema: ${request.topic}\n` +
      `Duración objetivo: ${request.durationSeconds} segundos (unas ${words} palabras).\n` +
      `Tono: ${TONE_INSTRUCTION[request.tone]}\n` +
      (request.styleId ? `Estilo: ${request.styleId}\n` : '') +
      (request.guidance ? `${request.guidance}\n` : '') +
      (request.sources
        ? `Fuentes propias:\n${request.sources}\n${CITATION_INSTRUCTION}\n`
        : request.research
          ? `Investigación de referencia (usa estos datos y no inventes otros):\n${request.research}\n`
          : '') +
      (request.guidance ? '' : 'Cierra con una frase que invite a seguir viendo el siguiente video. ') +
      'Responde únicamente con el guion.',
  };
}

/** Three different hooks, one per line, for the same topic. */
export function buildAnglesPrompt(request: NormalizedScriptDraftRequest): ScriptPrompt {
  const styleBit = request.styleSystemExtra
    ? ` ${request.styleSystemExtra}`
    : '';
  return {
    system:
      'Eres editor de videos cortos en español de México. ' +
      'Respondes con exactamente tres ángulos, uno por línea, sin numerar y sin markdown.' +
      styleBit,
    user:
      `Tema: ${request.topic}\n` +
      `Tono: ${TONE_INSTRUCTION[request.tone]}\n` +
      (request.styleId ? `Estilo: ${request.styleId}\n` : '') +
      'Tres ganchos distintos. Una frase por línea.',
  };
}

/** Keeps the first three non-empty lines. Fewer than three is not a choice. */
export function parseAngles(raw: string): readonly [string, string, string] {
  const lines = raw
    .replace(/```[a-zA-Z]*\n?/g, '')
    .replace(/```/g, '')
    .split(/\n+/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, '').replace(/^[-*•]\s*/, '').trim())
    .filter((line) => line.length > 0);
  if (lines.length < 3) {
    throw new ScriptDraftRuleViolationError(
      'script_angles',
      'El motor no devolvió tres ángulos.',
    );
  }
  return [lines[0], lines[1], lines[2]];
}

/**
 * Model answers arrive dressed: fences, headings, bold, footnote lists.
 * The renderer wraps raw sentences, so everything that is not narration goes.
 */
export function normalizeScriptDraft(raw: string): string {
  const withoutFences = raw.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '');
  // `[ \t]` and not `\s`: in multiline mode `\s` eats the newlines around a
  // heading and collapses the paragraph breaks the renderer needs.
  const withoutHeadings = withoutFences.replace(
    /^[ \t]{0,3}#{1,6}[ \t]*.*$/gm,
    '',
  );
  const withoutEmphasis = withoutHeadings
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|\s)[*_]([^*_\n]+)[*_](?=\s|$)/g, '$1$2');
  // A list item is its own paragraph: the video reads one idea per frame.
  const withoutBullets = withoutEmphasis.replace(
    /^[ \t]{0,3}([-*•]|\d+[.)])[ \t]+/gm,
    '\n\n',
  );
  const paragraphs = withoutBullets
    .split(/\n{2,}/)
    .map(paragraph =>
      paragraph
        .replace(/\s*\n\s*/g, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim(),
    )
    .filter(paragraph => paragraph.length > 0);

  const text = paragraphs.join('\n\n');
  if (text.length === 0) {
    throw new ScriptDraftRuleViolationError(
      'script_empty',
      'El motor de guion devolvió una respuesta vacía.',
    );
  }
  if (text.length <= MAX_SCRIPT_LENGTH) {
    return text;
  }
  // Cut on a sentence boundary rather than mid-word.
  const cut = text.slice(0, MAX_SCRIPT_LENGTH);
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('.\n'));
  return lastStop > 0 ? cut.slice(0, lastStop + 1).trim() : cut.trim();
}

/** Counts words the way a narrator would: whitespace separated tokens. */
export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Measures the script so the studio can show what it got before rendering. */
export function describeScriptDraft(
  scriptText: string,
  tone: ScriptDraftTone,
): ScriptDraft {
  const wordCount = countWords(scriptText);
  return {
    scriptText,
    wordCount,
    estimatedSeconds: Math.max(
      1,
      Math.round((wordCount / WORDS_PER_MINUTE) * 60),
    ),
    tone,
  };
}
