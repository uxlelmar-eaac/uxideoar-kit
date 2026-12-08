import {
  buildResearchSynthesizePrompt,
  mergeResearchWithBrief,
} from './url-research-synthesize';

describe('url-research-synthesize', () => {
  it('builds a synthesize prompt with style and material', () => {
    const prompt = buildResearchSynthesizePrompt({
      styleTitle: 'Noticiero',
      researchMarkdown: '# Sources\n\nTopic: X',
    });
    expect(prompt.system).toContain('brief');
    expect(prompt.user).toContain('Noticiero');
    expect(prompt.user).toContain('# Sources');
  });

  it('merges brief under a synthesis heading', () => {
    expect(mergeResearchWithBrief('# Sources\nA', 'Resumen corto')).toContain(
      '# Brief (síntesis)',
    );
    expect(mergeResearchWithBrief('# Sources\nA', '  ')).toBe('# Sources\nA');
  });
});
