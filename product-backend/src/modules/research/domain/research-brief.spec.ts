import {
  briefToMarkdown,
  extractJsonObject,
  parseModelBrief,
  parseResearchBrief,
  type BriefContent,
} from './research-brief';

const content: BriefContent = {
  summary: 'El ajolote vive en Xochimilco.',
  facts: [
    {
      id: 'f1',
      text: 'Es endémico del Valle de México.',
      sourceIds: ['s2'],
      verdict: 'supported',
    },
    {
      id: 'f2',
      text: 'Regenera extremidades.',
      sourceIds: [],
      verdict: 'unsupported',
    },
  ],
  angles: [
    { id: 'a1', hook: 'El monstruo que no envejece', pitch: 'Regeneración.' },
    { id: 'a2', hook: 'Un canal en peligro', pitch: 'Contaminación.' },
  ],
  risks: ['Cifras de población varían.'],
};

describe('research brief', () => {
  it('rejects a brief without engine and accepts a complete one', () => {
    expect(parseResearchBrief(content)).toBeNull();
    expect(
      parseResearchBrief({
        ...content,
        engine: 'extractive',
        generatedAt: '2026-11-13T00:00:00Z',
      }),
    ).not.toBeNull();
  });

  it('reads JSON inside a fenced model answer', () => {
    expect(extractJsonObject('Claro:\n```json\n{"summary":"x"}\n```')).toEqual({
      summary: 'x',
    });
    expect(extractJsonObject('sin json')).toBeNull();
  });

  it('maps cited source numbers to ids and drops unknown ones', () => {
    const raw = JSON.stringify({
      summary: 'S',
      facts: [{ text: 'Hecho', sources: [2, 9] }],
      angles: [{ hook: 'Gancho', pitch: 'P' }],
      risks: ['R'],
    });
    const brief = parseModelBrief(raw, ['s1', 's2']);
    expect(brief?.facts[0]).toEqual({
      id: 'f1',
      text: 'Hecho',
      sourceIds: ['s2'],
      verdict: null,
    });
    expect(brief?.angles[0].id).toBe('a1');
  });

  it('returns null when the model gives nothing usable', () => {
    expect(parseModelBrief('{"summary":"","facts":[]}', [])).toBeNull();
  });

  it('writes markdown with the chosen angle, citations and verdict flags', () => {
    const markdown = briefToMarkdown(content, {
      title: 'Ajolotes',
      question: '¿Por qué importan?',
      chosenAngleId: 'a2',
      sources: [
        { id: 's1', title: 'Nota', url: null },
        {
          id: 's2',
          title: 'Wikipedia',
          url: 'https://es.wikipedia.org/wiki/Ajolote',
        },
      ],
    });
    expect(markdown).toContain('## Ángulo elegido');
    expect(markdown).toContain('**Un canal en peligro**');
    expect(markdown).toContain('Es endémico del Valle de México. [2]');
    expect(markdown).toContain('Regenera extremidades. (sin respaldo)');
    expect(markdown).toContain('## Otros ángulos');
    expect(markdown).toContain(
      '2. Wikipedia — https://es.wikipedia.org/wiki/Ajolote',
    );
  });
});
