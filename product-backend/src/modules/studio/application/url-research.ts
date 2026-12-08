import { fetchSource, type SourceExcerpt } from '../../research/infrastructure/web-extract';

export {
  extractPageMaterial,
  extractPageMaterialHeuristic,
  type SourceExcerpt,
} from '../../research/infrastructure/web-extract';

export const MAX_RESEARCH_URLS = 5;
export const RESEARCH_TOPIC_BUDGET = 3000;

const URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

export type ResearchReadyKey = 'research.md' | 'brief.md';

/** Pull http(s) URLs from free text; dedupe; trim trailing punctuation. */
export function extractUrls(text: string, limit = MAX_RESEARCH_URLS): string[] {
  const found = text.match(URL_RE) ?? [];
  const cleaned = found.map((raw) =>
    raw.replace(/[.,;:!?)]+$/g, '').trim(),
  );
  const unique: string[] = [];
  for (const url of cleaned) {
    if (!url || unique.includes(url)) continue;
    unique.push(url);
    if (unique.length >= limit) break;
  }
  return unique;
}

function formatSourcesMarkdown(
  topic: string,
  sources: SourceExcerpt[],
  heading: '# Sources' | '# Brief',
): string {
  const blocks = sources.map((source, index) => {
    const n = index + 1;
    if (source.error) {
      return [
        `## Source ${n}`,
        `URL: ${source.url}`,
        `Error: ${source.error}`,
      ].join('\n');
    }
    return [
      `## Source ${n}`,
      `URL: ${source.url}`,
      `Title: ${source.title}`,
      `Tema: ${source.tema}`,
      `Texto:\n${source.texto || '(empty)'}`,
    ].join('\n');
  });
  return [
    heading,
    '',
    `Topic: ${topic}`,
    '',
    ...blocks,
  ].join('\n');
}

function topicOnlyMarkdown(
  topic: string,
  styleTitle: string,
  heading: '# Sources' | '# Brief',
): string {
  const tema = topic.slice(0, 200) || styleTitle;
  const texto =
    topic.trim() ||
    `Starter material for style ${styleTitle}. Expand facts before scripting.`;
  return [
    heading,
    '',
    `Topic: ${topic}`,
    '',
    '## Source 1',
    `Tema: ${tema}`,
    `Texto:\n${texto}`,
  ].join('\n');
}

/** Build research/brief markdown from topic text (optional URLs). */
export async function buildResearchMarkdown(input: {
  topic: string;
  styleTitle: string;
  readyKey: ResearchReadyKey;
}): Promise<{ markdown: string; urls: string[]; sources: SourceExcerpt[] }> {
  const heading = input.readyKey === 'brief.md' ? '# Brief' : '# Sources';
  const urls = extractUrls(input.topic);
  if (urls.length === 0) {
    return {
      markdown: topicOnlyMarkdown(input.topic, input.styleTitle, heading),
      urls: [],
      sources: [],
    };
  }
  const sources = await Promise.all(urls.map((url) => fetchSource(url)));
  return {
    markdown: formatSourcesMarkdown(input.topic, sources, heading),
    urls,
    sources,
  };
}

/** Topic string suitable for script draft engines (bounded). */
export function researchAsDraftTopic(markdown: string, fallback: string): string {
  const trimmed = markdown.trim() || fallback.trim();
  return trimmed.slice(0, RESEARCH_TOPIC_BUDGET);
}
