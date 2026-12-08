import { BadRequestException, Injectable } from '@nestjs/common';
import { ScriptDraftService } from '../../render/application/script-draft.service';
import type { StyleCard } from '../../styles/domain/style-card';
import { StudioProjectService } from './studio-project.service';
import {
  buildResearchMarkdown,
  type ResearchReadyKey,
} from './url-research';
import {
  buildResearchSynthesizePrompt,
  mergeResearchWithBrief,
} from './url-research-synthesize';

@Injectable()
export class UrlResearchService {
  constructor(
    private readonly projects: StudioProjectService,
    private readonly scripts: ScriptDraftService,
  ) {}

  /** Prefer research.md, else brief.md, from the card stages. */
  resolveReadyKey(card: StyleCard): ResearchReadyKey {
    const keys = (card.stages ?? []).map((stage) => stage.readyKey);
    if (keys.includes('research.md')) return 'research.md';
    if (keys.includes('brief.md')) return 'brief.md';
    return 'research.md';
  }

  cardNeedsResearch(card: StyleCard): boolean {
    return (card.stages ?? []).some(
      (stage) =>
        stage.readyKey === 'research.md' || stage.readyKey === 'brief.md',
    );
  }

  async researchProject(
    ownerId: number,
    projectId: string,
    topic: string,
  ): Promise<{
    readyKey: ResearchReadyKey;
    markdown: string;
    urls: string[];
  }> {
    const trimmed = topic.trim();
    if (!trimmed) {
      throw new BadRequestException('Topic or URL content is required.');
    }
    const detail = await this.projects.get(ownerId, projectId);
    if (!this.cardNeedsResearch(detail.card)) {
      throw new BadRequestException(
        'This style has no research or brief stage.',
      );
    }
    const readyKey = this.resolveReadyKey(detail.card);
    const { markdown: extract, urls } = await buildResearchMarkdown({
      topic: trimmed,
      styleTitle: detail.card.title,
      readyKey,
    });
    const brief = await this.scripts.synthesizeResearch(
      buildResearchSynthesizePrompt({
        styleTitle: detail.card.title,
        researchMarkdown: extract,
      }),
      { id: ownerId },
    );
    const markdown = brief
      ? mergeResearchWithBrief(extract, brief)
      : extract;
    await this.projects.upsertArtifact(ownerId, projectId, {
      readyKey,
      kind: 'markdown',
      textContent: markdown,
    });
    if (brief && readyKey === 'research.md') {
      await this.projects.upsertArtifact(ownerId, projectId, {
        readyKey: 'brief.md',
        kind: 'markdown',
        textContent: brief,
      });
    }
    return { readyKey, markdown, urls };
  }
}
