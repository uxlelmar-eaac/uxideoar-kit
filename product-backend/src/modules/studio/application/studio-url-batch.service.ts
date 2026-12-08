import { BadRequestException, Injectable } from '@nestjs/common';
import { StudioAgentService } from './studio-agent.service';
import { StudioProjectService } from './studio-project.service';
import { extractUrls, MAX_RESEARCH_URLS } from './url-research';

export interface UrlBatchProjectResult {
  readonly projectId: string;
  readonly url: string;
  readonly toolsRun: readonly string[];
}

/**
 * Creates one studio project per URL and kicks the agent on each (Sloth lote).
 */
@Injectable()
export class StudioUrlBatchService {
  constructor(
    private readonly projects: StudioProjectService,
    private readonly agent: StudioAgentService,
  ) {}

  async createAndKick(input: {
    readonly ownerId: number;
    readonly styleId: string;
    readonly formatId?: string;
    readonly content: string;
  }): Promise<{ projects: UrlBatchProjectResult[] }> {
    const urls = extractUrls(input.content, MAX_RESEARCH_URLS);
    if (urls.length < 2) {
      throw new BadRequestException({
        code: 'URL_BATCH_TOO_SMALL',
        message: 'URL batch requires at least two http(s) links.',
      });
    }

    const projects: UrlBatchProjectResult[] = [];
    for (const url of urls) {
      const created = await this.projects.create(input.ownerId, {
        styleId: input.styleId,
        title: url.slice(0, 120),
        formatId: input.formatId,
        brief: url,
      });
      const chat = await this.agent.chat(input.ownerId, created.id, url);
      projects.push({
        projectId: created.id,
        url,
        toolsRun: chat.toolsRun,
      });
    }
    return { projects };
  }
}
