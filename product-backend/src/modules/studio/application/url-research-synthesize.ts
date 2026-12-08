import type { ScriptPrompt } from '../../render/domain/script-draft';

const SYNTHESIS_BUDGET = 3500;

/** Prompt: structured brief from extracted research markdown (no web search). */
export function buildResearchSynthesizePrompt(input: {
  styleTitle: string;
  researchMarkdown: string;
}): ScriptPrompt {
  const excerpt = input.researchMarkdown.trim().slice(0, SYNTHESIS_BUDGET);
  return {
    system:
      'Eres investigador editorial de videos cortos en español de México. ' +
      'Sintetizas fuentes ya extraídas en un brief claro para guionistas. ' +
      'No inventes hechos que no estén en el material. ' +
      'Responde en markdown con secciones: Resumen, Hechos clave, Ángulos, Riesgos.',
    user:
      `Estilo del video: ${input.styleTitle}\n\n` +
      `Material de investigación:\n${excerpt}\n\n` +
      'Escribe el brief estructurado.',
  };
}

/** Merges extract + LLM brief into one markdown document. */
export function mergeResearchWithBrief(
  extractMarkdown: string,
  briefMarkdown: string,
): string {
  const brief = briefMarkdown.trim();
  if (!brief) return extractMarkdown;
  return `${extractMarkdown.trim()}\n\n---\n\n# Brief (síntesis)\n\n${brief}`;
}
