import { BadRequestException } from '@nestjs/common';
import type { StyleCard } from '../../styles/domain/style-card';
import { extractPageMaterial, extractUrls } from './url-research';
import { UrlResearchService } from './url-research.service';

function cardWith(
  stages: Array<{ name: string; readyKey: string; phase: 'idea' }>,
): StyleCard {
  return {
    id: 'noticiero',
    title: 'Noticiero',
    description: '',
    skill: 'noticiero',
    icon: 'news',
    owned: false,
    scriptSystemExtra: '',
    defaults: {
      preferredFormatId: 'tiktok',
      defaultTone: 'directo',
      defaultLookId: 'plano',
      voiceRecommended: true,
    },
    stages,
  };
}

describe('extractUrls', () => {
  it('extracts multiple URLs and trims punctuation', () => {
    expect(
      extractUrls(
        'See https://a.example/x. and https://b.example/y! also https://a.example/x',
      ),
    ).toEqual(['https://a.example/x', 'https://b.example/y']);
  });

  it('respects the max URL limit', () => {
    const text = Array.from(
      { length: 8 },
      (_, i) => `https://n${i}.example/p`,
    ).join(' ');
    expect(extractUrls(text, 5)).toHaveLength(5);
  });
});

describe('extractPageMaterial', () => {
  it('reads title and og description', () => {
    const html = `
      <html><head>
        <title>Hello &amp; World</title>
        <meta property="og:description" content="Lead sentence." />
      </head><body><p>Body copy here.</p></body></html>`;
    const material = extractPageMaterial(html, 'https://ex.test');
    expect(material.title).toBe('Hello & World');
    expect(material.tema).toBe('Hello & World');
    expect(material.texto).toContain('Lead sentence.');
    expect(material.texto).toContain('Body copy here.');
  });
});

describe('UrlResearchService', () => {
  const projects = {
    get: jest.fn(),
    upsertArtifact: jest.fn(),
  };
  const scripts = {
    synthesizeResearch: jest.fn(async () => null as string | null),
  };
  const service = new UrlResearchService(projects as never, scripts as never);

  beforeEach(() => {
    jest.clearAllMocks();
    scripts.synthesizeResearch.mockResolvedValue(null);
  });

  it('resolves research.md over brief.md', () => {
    expect(
      service.resolveReadyKey(
        cardWith([
          { name: 'Sources', readyKey: 'research.md', phase: 'idea' },
          { name: 'Brief', readyKey: 'brief.md', phase: 'idea' },
        ]),
      ),
    ).toBe('research.md');
    expect(
      service.resolveReadyKey(
        cardWith([{ name: 'Brief', readyKey: 'brief.md', phase: 'idea' }]),
      ),
    ).toBe('brief.md');
  });

  it('rejects empty topic', async () => {
    await expect(service.researchProject(1, 'p1', '  ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('writes artifact for styles with research stage', async () => {
    projects.get.mockResolvedValue({
      card: cardWith([
        { name: 'Sources', readyKey: 'research.md', phase: 'idea' },
      ]),
      project: { id: 'p1' },
    });
    projects.upsertArtifact.mockResolvedValue({});
    const result = await service.researchProject(
      1,
      'p1',
      'Climate news without links',
    );
    expect(result.readyKey).toBe('research.md');
    expect(result.markdown).toContain('# Sources');
    expect(result.markdown).toContain('Tema:');
    expect(projects.upsertArtifact).toHaveBeenCalledWith(
      1,
      'p1',
      expect.objectContaining({ readyKey: 'research.md', kind: 'markdown' }),
    );
  });

  it('merges LLM brief when the script engine responds', async () => {
    projects.get.mockResolvedValue({
      card: cardWith([
        { name: 'Sources', readyKey: 'research.md', phase: 'idea' },
      ]),
      project: { id: 'p1' },
    });
    projects.upsertArtifact.mockResolvedValue({});
    scripts.synthesizeResearch.mockResolvedValue(
      '## Resumen\nHecho A.\n## Ángulos\nÁngulo 1',
    );
    const result = await service.researchProject(1, 'p1', 'Topic alone');
    expect(result.markdown).toContain('# Brief (síntesis)');
    expect(result.markdown).toContain('Hecho A');
    expect(projects.upsertArtifact).toHaveBeenCalledWith(
      1,
      'p1',
      expect.objectContaining({ readyKey: 'brief.md', kind: 'markdown' }),
    );
  });
});
