import { searchDuckDuckGo } from './duckduckgo.search';
import {
  clampSearchLimit,
  dedupeHits,
  SearchEngineError,
  type SearchEngine,
  type SearchHit,
  type SearchOptions,
} from './search-engine';
import { searchSearxng, searxngBaseUrl } from './searxng.search';
import { searchWikipedia } from './wikipedia.search';

const FALLBACK_WIKIPEDIA_LANGUAGE = 'en';

/** Round-robin so no single backend fills the whole page of results. */
export function interleaveHits(groups: readonly SearchHit[][]): SearchHit[] {
  const merged: SearchHit[] = [];
  const longest = Math.max(0, ...groups.map(group => group.length));
  for (let index = 0; index < longest; index += 1) {
    for (const group of groups) {
      if (group[index]) merged.push(group[index]);
    }
  }
  return merged;
}

/**
 * The keyless researcher: the deployment's SearXNG (if any), Wikipedia and
 * DuckDuckGo, asked together. One backend failing never fails the search.
 */
export class LocalSearchEngine implements SearchEngine {
  readonly id = 'local' as const;

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly searxngUrl: string | null = searxngBaseUrl(),
  ) {}

  get hasSearxng(): boolean {
    return this.searxngUrl !== null;
  }

  async search(
    query: string,
    options: SearchOptions = {},
  ): Promise<SearchHit[]> {
    const language = options.language ?? 'es';
    const limit = clampSearchLimit(options.limit);
    const wikipediaLimit = Math.ceil(limit / 2);
    const asks: Array<Promise<SearchHit[]>> = [
      this.searxngUrl
        ? searchSearxng(this.searxngUrl, query, language, this.fetchImpl)
        : Promise.resolve([]),
      searchWikipedia(query, language, wikipediaLimit, this.fetchImpl),
      searchDuckDuckGo(query, language, this.fetchImpl),
    ];
    const settled = await Promise.allSettled(asks);
    const groups = settled.map(result =>
      result.status === 'fulfilled' ? result.value : [],
    );
    if (groups[1].length < 2 && language !== FALLBACK_WIKIPEDIA_LANGUAGE) {
      groups[1] = groups[1].concat(
        await searchWikipedia(
          query,
          FALLBACK_WIKIPEDIA_LANGUAGE,
          wikipediaLimit,
          this.fetchImpl,
        ).catch(() => []),
      );
    }
    const hits = dedupeHits(interleaveHits(groups), limit);
    if (
      hits.length === 0 &&
      settled.every(result => result.status === 'rejected')
    ) {
      throw new SearchEngineError(
        'El investigador local no pudo contactar a ningún buscador.',
      );
    }
    return hits;
  }
}
