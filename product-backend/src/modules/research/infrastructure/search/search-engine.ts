/** Engines a user can pick in the workshop. `local` needs no key and is always there. */
export const SEARCH_ENGINE_IDS = ['local', 'tavily'] as const;
export type SearchEngineId = (typeof SEARCH_ENGINE_IDS)[number];

/** Where a hit came from, shown next to it. */
export type SearchHitOrigin = 'wikipedia' | 'duckduckgo' | 'searxng' | 'tavily';

export interface SearchHit {
  readonly title: string;
  readonly url: string;
  readonly snippet: string;
  readonly origin: SearchHitOrigin;
  /** Page text when the engine already extracted it (Tavily raw content, Wikipedia extract). */
  readonly content?: string;
}

export interface SearchOptions {
  /** Two-letter language for the results, `es` by default. */
  readonly language?: string;
  readonly limit?: number;
}

export interface SearchEngine {
  readonly id: SearchEngineId;
  search(query: string, options?: SearchOptions): Promise<SearchHit[]>;
}

export class SearchEngineError extends Error {}

export const DEFAULT_SEARCH_LIMIT = 8;
export const MAX_SEARCH_LIMIT = 15;
export const SEARCH_TIMEOUT_MS = 10_000;

export const clampSearchLimit = (limit?: number): number =>
  Math.min(Math.max(limit ?? DEFAULT_SEARCH_LIMIT, 1), MAX_SEARCH_LIMIT);

/** Same page, same hit: ignores protocol, `www.`, trailing slash and fragment. */
export function canonicalHitUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    return `${host}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`;
  } catch {
    return url;
  }
}

export function dedupeHits(
  hits: readonly SearchHit[],
  limit: number,
): SearchHit[] {
  const seen = new Set<string>();
  const unique: SearchHit[] = [];
  for (const hit of hits) {
    const key = canonicalHitUrl(hit.url);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(hit);
    if (unique.length >= limit) break;
  }
  return unique;
}
