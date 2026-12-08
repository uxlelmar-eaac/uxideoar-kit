import {
  clampSearchLimit,
  SEARCH_TIMEOUT_MS,
  SearchEngineError,
  type SearchEngine,
  type SearchHit,
  type SearchOptions,
} from './search-engine';

const MAX_CONTENT_CHARS = 20_000;

type TavilyResult = {
  title?: string;
  url?: string;
  content?: string;
  raw_content?: string | null;
};

/** Tavily search with the user's own key; returns each page's cleaned text too. */
export class TavilySearchEngine implements SearchEngine {
  readonly id = 'tavily' as const;

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = 'https://api.tavily.com',
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async search(
    query: string,
    options: SearchOptions = {},
  ): Promise<SearchHit[]> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}/search`, {
        method: 'POST',
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS * 2),
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          query,
          max_results: clampSearchLimit(options.limit),
          search_depth: 'basic',
          include_raw_content: true,
        }),
      });
    } catch (error) {
      throw new SearchEngineError(
        `Tavily no respondió: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    if (response.status === 401 || response.status === 403) {
      throw new SearchEngineError(
        'Tavily rechazó la llave. Revísala en Conexiones de IA.',
      );
    }
    if (response.status === 429 || response.status === 432) {
      throw new SearchEngineError('Se agotó el cupo de búsquedas de Tavily.');
    }
    if (!response.ok)
      throw new SearchEngineError(`Tavily respondió ${response.status}.`);
    const body = (await response.json()) as { results?: TavilyResult[] };
    return (body.results ?? [])
      .filter((result): result is TavilyResult & { url: string } =>
        Boolean(result.url),
      )
      .map(result => ({
        title: (result.title ?? result.url).slice(0, 300),
        url: result.url,
        snippet: (result.content ?? '').slice(0, 500),
        origin: 'tavily' as const,
        content:
          (result.raw_content ?? result.content ?? '').slice(
            0,
            MAX_CONTENT_CHARS,
          ) || undefined,
      }));
  }
}
