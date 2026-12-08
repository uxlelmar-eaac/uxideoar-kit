import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { AiConnectionService } from '../../ai/application/ai-connection.service';
import { LocalSearchEngine } from '../infrastructure/search/local.search-engine';
import {
  SearchEngineError,
  type SearchEngine,
  type SearchEngineId,
  type SearchHit,
} from '../infrastructure/search/search-engine';
import { TavilySearchEngine } from '../infrastructure/search/tavily.search-engine';

export interface SearchEngineView {
  id: SearchEngineId;
  available: boolean;
  /** Backends behind the engine, shown as a hint ("Wikipedia, DuckDuckGo"). */
  backends: string[];
  isDefault: boolean;
}

/** Picks the user's search engine: their Tavily key when connected, the keyless researcher otherwise. */
@Injectable()
export class ResearchSearchService {
  private readonly local = new LocalSearchEngine();

  constructor(private readonly aiConnections: AiConnectionService) {}

  async engines(ownerId: number): Promise<SearchEngineView[]> {
    const tavily = await this.aiConnections.credentialsForSearch(ownerId);
    const localBackends = [
      'Wikipedia',
      'DuckDuckGo',
      ...(this.local.hasSearxng ? ['SearXNG'] : []),
    ];
    return [
      {
        id: 'local',
        available: true,
        backends: localBackends,
        isDefault: !tavily,
      },
      {
        id: 'tavily',
        available: tavily !== null,
        backends: ['Tavily'],
        isDefault: tavily !== null,
      },
    ];
  }

  async engineFor(
    ownerId: number,
    requested?: SearchEngineId,
  ): Promise<SearchEngine> {
    if (requested === 'local') return this.local;
    const tavily = await this.aiConnections.credentialsForSearch(ownerId);
    if (tavily) return new TavilySearchEngine(tavily.apiKey, tavily.baseUrl);
    if (requested === 'tavily') {
      throw new BadRequestException(
        'Connect your Tavily key in AI connections to search with it.',
      );
    }
    return this.local;
  }

  async search(
    ownerId: number,
    input: {
      query: string;
      engine?: SearchEngineId;
      limit?: number;
      language?: string;
    },
  ): Promise<{ engine: SearchEngineId; hits: SearchHit[] }> {
    const query = input.query.trim();
    if (!query) throw new BadRequestException('Write what to search for.');
    const engine = await this.engineFor(ownerId, input.engine);
    try {
      const hits = await engine.search(query, {
        limit: input.limit,
        language: input.language,
      });
      return { engine: engine.id, hits };
    } catch (error) {
      if (error instanceof SearchEngineError)
        throw new BadGatewayException(error.message);
      throw error;
    }
  }
}
