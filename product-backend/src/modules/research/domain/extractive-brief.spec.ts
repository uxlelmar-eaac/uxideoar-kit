import {
  answerExtractively,
  buildExtractiveBrief,
  checkFactsExtractively,
  splitSentences,
} from './extractive-brief';
import { applyFactCheck, citedSourceIds } from './research-prompts';

const sources = [
  {
    id: 's1',
    title: 'Ajolote',
    text:
      'El ajolote es un anfibio endémico del sistema lacustre del Valle de México. ' +
      'Puede regenerar extremidades, partes del corazón y del cerebro sin dejar cicatriz. ' +
      'Su población silvestre cayó drásticamente desde 1998 por la contaminación de los canales.',
  },
  {
    id: 's2',
    title: 'Xochimilco',
    text:
      'Xochimilco conserva canales y chinampas donde todavía vive el ajolote en estado silvestre. ' +
      'Los chinamperos colaboran con científicos para crear refugios de agua limpia para el ajolote.',
  },
];

describe('extractive brief', () => {
  it('splits text into readable sentences', () => {
    expect(splitSentences('Corta. ' + sources[0].text)).toHaveLength(3);
  });

  it('builds the same brief from the same material, citing real sentences', () => {
    const first = buildExtractiveBrief(
      '¿Por qué el ajolote está en peligro?',
      sources,
    );
    const second = buildExtractiveBrief(
      '¿Por qué el ajolote está en peligro?',
      sources,
    );
    expect(first).toEqual(second);
    expect(first.facts.length).toBeGreaterThan(0);
    expect(first.angles).toEqual([]);
    for (const fact of first.facts) {
      const source = sources.find(item => item.id === fact.sourceIds[0]);
      expect(source?.text).toContain(fact.text);
    }
    expect(first.risks.some(risk => risk.includes('cifras'))).toBe(true);
  });

  it('marks a fact supported when its key terms appear in a source', () => {
    const checked = checkFactsExtractively(
      [
        {
          id: 'f1',
          text: 'El ajolote regenera extremidades sin cicatriz.',
          sourceIds: [],
          verdict: null,
        },
        {
          id: 'f2',
          text: 'Los pingüinos emperador cruzan la Antártida en invierno.',
          sourceIds: [],
          verdict: null,
        },
      ],
      sources,
    );
    expect(checked[0]).toMatchObject({
      verdict: 'supported',
      sourceIds: ['s1'],
    });
    expect(checked[1].verdict).toBe('unsupported');
  });

  it('answers with cited sentences, or says nothing was found', () => {
    const answer = answerExtractively(
      '¿Dónde vive el ajolote silvestre?',
      sources,
    );
    expect(answer.content).toMatch(/\[\d\]/);
    expect(answer.citations.length).toBeGreaterThan(0);
    expect(answerExtractively('x', []).citations).toEqual([]);
  });

  it('reads model verdicts and citations by source number', () => {
    const facts = [{ id: 'f1', text: 'x', sourceIds: [], verdict: null }];
    expect(
      applyFactCheck(
        '{"verdicts":[{"id":"f1","verdict":"disputed","sources":[2]}]}',
        facts,
        ['s1', 's2'],
      ),
    ).toEqual([
      { id: 'f1', text: 'x', sourceIds: ['s2'], verdict: 'disputed' },
    ]);
    expect(applyFactCheck('nada', facts, [])).toBeNull();
    expect(
      citedSourceIds('Dato [2]. Otro [1, 2] y [9].', ['s1', 's2']),
    ).toEqual(['s2', 's1']);
  });
});
