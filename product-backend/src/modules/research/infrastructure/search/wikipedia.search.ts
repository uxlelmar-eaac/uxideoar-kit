import { OUTBOUND_USER_AGENT } from '../web-extract';
import { SEARCH_TIMEOUT_MS, type SearchHit } from './search-engine';

type WikipediaPage = {
  title?: string;
  fullurl?: string;
  extract?: string;
  index?: number;
};
type WikipediaResponse = { query?: { pages?: WikipediaPage[] } };

const SNIPPET_CHARS = 300;

export function wikipediaSearchUrl(
  query: string,
  language: string,
  limit: number,
): string {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: String(limit),
    prop: 'extracts|info',
    inprop: 'url',
    exintro: '1',
    explaintext: '1',
    exlimit: 'max',
    origin: '*',
  });
  return `https://${language}.wikipedia.org/w/api.php?${params.toString()}`;
}

/** Pages in search-rank order, each with its plain-text introduction. */
export function parseWikipediaResponse(body: WikipediaResponse): SearchHit[] {
  return [...(body.query?.pages ?? [])]
    .filter(
      (page): page is WikipediaPage & { title: string; fullurl: string } =>
        Boolean(page.title && page.fullurl),
    )
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map(page => {
      const extract = (page.extract ?? '').trim();
      return {
        title: `${page.title} — Wikipedia`,
        url: page.fullurl,
        snippet: extract.slice(0, SNIPPET_CHARS),
        origin: 'wikipedia' as const,
        content: extract || undefined,
      };
    });
}

export async function searchWikipedia(
  query: string,
  language: string,
  limit: number,
  fetchImpl: typeof fetch = fetch,
): Promise<SearchHit[]> {
  const response = await fetchImpl(wikipediaSearchUrl(query, language, limit), {
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    headers: { 'User-Agent': OUTBOUND_USER_AGENT },
  });
  if (!response.ok) throw new Error(`Wikipedia ${response.status}`);
  return parseWikipediaResponse((await response.json()) as WikipediaResponse);
}
