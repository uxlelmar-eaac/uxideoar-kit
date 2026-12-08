import { OUTBOUND_USER_AGENT } from '../web-extract';
import { SEARCH_TIMEOUT_MS, type SearchHit } from './search-engine';

type SearxngResponse = {
  results?: Array<{ title?: string; url?: string; content?: string }>;
};

/**
 * The deployment's own SearXNG, when `RESEARCH_SEARXNG_URL` points at one.
 * Operators set this URL, so it may be a private address on purpose.
 */
export function searxngBaseUrl(
  raw: string | undefined = process.env.RESEARCH_SEARXNG_URL,
): string | null {
  const value = raw?.trim().replace(/\/+$/, '');
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}

export function parseSearxngResponse(body: SearxngResponse): SearchHit[] {
  return (body.results ?? [])
    .filter(
      (result): result is { title?: string; url: string; content?: string } =>
        Boolean(result.url && /^https?:\/\//.test(result.url)),
    )
    .map(result => ({
      title: (result.title ?? result.url).slice(0, 300),
      url: result.url,
      snippet: (result.content ?? '').slice(0, 500),
      origin: 'searxng' as const,
    }));
}

export async function searchSearxng(
  baseUrl: string,
  query: string,
  language: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SearchHit[]> {
  const params = new URLSearchParams({ q: query, format: 'json', language });
  const response = await fetchImpl(`${baseUrl}/search?${params.toString()}`, {
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    headers: { 'User-Agent': OUTBOUND_USER_AGENT, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`SearXNG ${response.status}`);
  return parseSearxngResponse((await response.json()) as SearxngResponse);
}
