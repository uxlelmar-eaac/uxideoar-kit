import { verticalOf, type Vertical } from './verticals';
import type { VideoTemplate } from './video-templates';

/** One own source the script may cite as `[n]`. */
export interface GroundingSource {
  readonly title: string;
  readonly url: string | null;
  readonly text: string;
}

export interface Citation {
  readonly n: number;
  readonly title: string;
  readonly url: string | null;
}

export interface CreativeContext {
  readonly vertical: Vertical;
  readonly template: VideoTemplate | null;
  readonly sources: readonly GroundingSource[];
}

/** Room each source gets in the prompt; the total stays under the research cap. */
export const MAX_SOURCE_CHARS = 2_400;
export const MAX_GROUNDING_SOURCES = 5;
const WORDS_PER_SECOND = 2.5;

export const creativeContext = (input: {
  verticalId?: string | null;
  template?: VideoTemplate | null;
  sources?: readonly GroundingSource[];
}): CreativeContext => ({
  vertical: verticalOf(input.verticalId),
  template: input.template ?? null,
  sources: (input.sources ?? [])
    .filter(source => source.text.trim().length > 0)
    .slice(0, MAX_GROUNDING_SOURCES),
});

/** Extra lines for the script prompt: audience, structure, pacing and closing call. */
export const guidanceLines = (context: CreativeContext): string => {
  const { vertical, template } = context;
  const lines = [
    `Público: ${vertical.audience}.`,
    `Estructura: ${template?.structure ?? vertical.structure}.`,
  ];
  if (template) {
    const words = Math.round(template.secondsPerScene * WORDS_PER_SECOND);
    lines.push(
      `Formato: ${template.label}. Escribe un párrafo por escena, de unas ${words} palabras cada uno (unos ${template.secondsPerScene} segundos).`,
    );
  }
  lines.push(`Cierre: ${template?.cta ?? vertical.cta}`);
  return lines.join('\n');
};

/** Numbered own sources; the model cites them as [1], [2]… */
export const sourcesBlock = (sources: readonly GroundingSource[]): string =>
  sources
    .map((source, index) => {
      const head = `[${index + 1}] ${source.title}${source.url ? ` (${source.url})` : ''}`;
      return `${head}\n${source.text.trim().slice(0, MAX_SOURCE_CHARS)}`;
    })
    .join('\n\n');

export const CITATION_INSTRUCTION =
  'Usa solo los datos de las fuentes numeradas y no inventes otros. Después de cada dato tomado de una fuente escribe su número entre corchetes, por ejemplo [1].';

/** The sources the script actually cites, in order of their number. */
export const citationsIn = (
  script: string,
  sources: readonly GroundingSource[],
): Citation[] => {
  const used = new Set<number>();
  for (const match of script.matchAll(/\[(\d{1,2})\]/g))
    used.add(Number(match[1]));
  return [...used]
    .filter(n => n >= 1 && n <= sources.length)
    .sort((left, right) => left - right)
    .map(n => ({ n, title: sources[n - 1].title, url: sources[n - 1].url }));
};

/** Citation marks are for reading, not for the narrator or the frame. */
export const stripCitations = (text: string): string =>
  text
    .replace(/\s*\[\d{1,2}(?:\s*,\s*\d{1,2})*\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
