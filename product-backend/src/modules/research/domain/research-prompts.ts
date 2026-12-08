import type { ScriptPrompt } from '../../render/domain/script-draft';
import {
  extractJsonObject,
  FACT_VERDICTS,
  type BriefFact,
  type FactVerdict,
} from './research-brief';

export interface PromptSource {
  readonly id: string;
  readonly title: string;
  readonly url: string | null;
  readonly text: string;
}

/** Room for source text in one prompt; split evenly so a long page cannot crowd out the rest. */
const SOURCES_BUDGET_CHARS = 24_000;
const MIN_PER_SOURCE_CHARS = 1_500;
const HISTORY_TURNS = 6;

const EDITOR_ROLE =
  'Eres investigador editorial de videos cortos en español de México. ' +
  'Trabajas solo con las fuentes numeradas que te dan; no inventes datos.';

export function numberedSources(sources: readonly PromptSource[]): string {
  const perSource = Math.max(
    MIN_PER_SOURCE_CHARS,
    Math.floor(SOURCES_BUDGET_CHARS / Math.max(sources.length, 1)),
  );
  return sources
    .map((source, index) =>
      [
        `[${index + 1}] ${source.title}${source.url ? ` (${source.url})` : ''}`,
        source.text.slice(0, perSource),
      ].join('\n'),
    )
    .join('\n\n');
}

export function buildBriefPrompt(input: {
  question: string;
  sources: readonly PromptSource[];
}): ScriptPrompt {
  return {
    system:
      `${EDITOR_ROLE} Responde SOLO un objeto JSON con esta forma: ` +
      '{"summary": string, "facts": [{"text": string, "sources": number[]}], ' +
      '"angles": [{"hook": string, "pitch": string}], "risks": string[]}. ' +
      'Hasta 10 hechos verificables, cada uno con los números de las fuentes que lo dicen. ' +
      'Tres ángulos para un video: gancho de una línea y por qué funciona. ' +
      'Riesgos: datos dudosos, contradicciones entre fuentes o temas sensibles.',
    user: `Pregunta de investigación: ${input.question}\n\nFuentes:\n${numberedSources(input.sources)}`,
  };
}

export function buildFactCheckPrompt(input: {
  facts: readonly BriefFact[];
  sources: readonly PromptSource[];
}): ScriptPrompt {
  const facts = input.facts.map(fact => `${fact.id}: ${fact.text}`).join('\n');
  return {
    system:
      `${EDITOR_ROLE} Verifica cada afirmación contra las fuentes. Responde SOLO JSON: ` +
      '{"verdicts": [{"id": string, "verdict": "supported" | "unsupported" | "disputed", "sources": number[]}]}. ' +
      'supported: una fuente lo dice; disputed: las fuentes se contradicen; unsupported: ninguna lo dice.',
    user: `Afirmaciones:\n${facts}\n\nFuentes:\n${numberedSources(input.sources)}`,
  };
}

/** Model verdicts applied to the facts; a fact the model skipped keeps its previous verdict. */
export function applyFactCheck(
  raw: string,
  facts: readonly BriefFact[],
  sourceIdsInOrder: readonly string[],
): BriefFact[] | null {
  const parsed = extractJsonObject(raw) as { verdicts?: unknown } | null;
  if (!parsed || !Array.isArray(parsed.verdicts)) return null;
  const byId = new Map<string, { verdict: FactVerdict; sources: string[] }>();
  for (const item of parsed.verdicts as Array<{
    id?: unknown;
    verdict?: unknown;
    sources?: unknown;
  }>) {
    if (
      typeof item.id !== 'string' ||
      !FACT_VERDICTS.includes(item.verdict as FactVerdict)
    )
      continue;
    const numbers = Array.isArray(item.sources) ? item.sources.map(Number) : [];
    const sources = numbers
      .map(n => sourceIdsInOrder[n - 1])
      .filter((id): id is string => Boolean(id));
    byId.set(item.id, { verdict: item.verdict as FactVerdict, sources });
  }
  if (byId.size === 0) return null;
  return facts.map(fact => {
    const check = byId.get(fact.id);
    if (!check) return fact;
    return {
      ...fact,
      verdict: check.verdict,
      sourceIds: [...new Set([...fact.sourceIds, ...check.sources])],
    };
  });
}

export function buildAskPrompt(input: {
  question: string;
  history: ReadonlyArray<{ role: string; content: string }>;
  sources: readonly PromptSource[];
}): ScriptPrompt {
  const history = input.history
    .slice(-HISTORY_TURNS)
    .map(
      turn =>
        `${turn.role === 'user' ? 'Usuario' : 'Asistente'}: ${turn.content}`,
    )
    .join('\n');
  return {
    system:
      `${EDITOR_ROLE} Responde en español, breve y claro. Cita cada dato con el número de su fuente entre corchetes, ` +
      'como [2]. Si las fuentes no lo dicen, dilo.',
    user:
      `Fuentes:\n${numberedSources(input.sources)}\n\n` +
      (history ? `Conversación previa:\n${history}\n\n` : '') +
      `Pregunta: ${input.question}`,
  };
}

/** Source ids cited as [n] in an answer, in order of first mention. */
export function citedSourceIds(
  answer: string,
  sourceIdsInOrder: readonly string[],
): string[] {
  const ids = [...answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)]
    .flatMap(match =>
      match[1].split(',').map(n => sourceIdsInOrder[Number(n.trim()) - 1]),
    )
    .filter((id): id is string => Boolean(id));
  return [...new Set(ids)];
}
