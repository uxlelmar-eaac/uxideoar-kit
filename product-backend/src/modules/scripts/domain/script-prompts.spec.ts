import {
  applyRewrite,
  buildDraftBlocksPrompt,
  parseChatAnswer,
  parseModelBlocks,
  parsePublish,
  parseReviewNotes,
} from './script-prompts';

describe('script prompts', () => {
  it('numbers the chosen facts and asks for blocks in JSON', () => {
    const prompt = buildDraftBlocksPrompt({
      title: 'Ajolotes',
      tone: 'cercano',
      durationSeconds: 60,
      brief: {
        question: '¿Por qué regeneran?',
        summary: 'Resumen.',
        angle: { hook: 'Un corazón nuevo', pitch: 'Sorpresa.' },
        facts: [
          { id: 'f3', text: 'Regenera el corazón.' },
          { id: 'f7', text: 'Vive en Xochimilco.' },
        ],
        risks: ['No exagerar.'],
      },
    });
    expect(prompt.user).toContain('F1. Regenera el corazón.');
    expect(prompt.user).toContain('F2. Vive en Xochimilco.');
    expect(prompt.user).toContain('Ángulo elegido: Un corazón nuevo');
    expect(prompt.user).toContain('150 palabras');
    expect(prompt.user).toContain('"blocks"');
  });

  it('maps fact numbers to ids and drops unknown ones', () => {
    const blocks = parseModelBlocks(
      '```json\n{"blocks":[{"kind":"hook","text":"¿Sabías?","facts":[]},' +
        '{"kind":"body","text":"Regenera **su corazón**.","facts":[1,9]},' +
        '{"kind":"outro","text":"Sígueme.","facts":[2]}]}\n```',
      ['f3', 'f7'],
    );
    expect(blocks).toEqual([
      { id: 'b1', kind: 'hook', text: '¿Sabías?', factIds: [] },
      { id: 'b2', kind: 'body', text: 'Regenera su corazón.', factIds: ['f3'] },
      { id: 'b3', kind: 'body', text: 'Sígueme.', factIds: ['f7'] },
    ]);
  });

  it('still makes blocks from a plain-text answer', () => {
    const blocks = parseModelBlocks('Gancho.\n\nIdea.\n\nCierre.', []);
    expect(blocks.map(block => block.kind)).toEqual(['hook', 'body', 'cta']);
  });

  it('replaces only the selection when there was one', () => {
    const block = {
      id: 'b1',
      kind: 'body' as const,
      text: 'Uno. Dos largo. Tres.',
      factIds: [],
    };
    expect(applyRewrite(block, 'Dos.', 'Dos largo.')).toBe('Uno. Dos. Tres.');
    expect(applyRewrite(block, 'Todo nuevo.')).toBe('Todo nuevo.');
  });

  it('reads chat changes by block number', () => {
    const answer = parseChatAnswer(
      '{"reply":"Listo.","changes":[{"block":2,"text":"Nuevo."},{"block":5,"text":"X"}]}',
      ['b1', 'b2'],
    );
    expect(answer).toEqual({
      reply: 'Listo.',
      changes: [{ blockId: 'b2', text: 'Nuevo.' }],
    });
    expect(parseChatAnswer('Solo texto', ['b1'])).toEqual({
      reply: 'Solo texto',
      changes: [],
    });
  });

  it('parses publish copy and review notes', () => {
    expect(
      parsePublish('{"title":"T","description":"D","hashtags":["a"]}'),
    ).toEqual({
      title: 'T',
      description: 'D',
      hashtags: ['#a'],
    });
    expect(parsePublish('nada')).toBeNull();
    expect(
      parseReviewNotes(
        '{"notes":[{"block":1,"note":"Gancho débil."},{"note":"General."}]}',
        ['b1'],
      ),
    ).toEqual([
      { blockId: 'b1', note: 'Gancho débil.' },
      { blockId: null, note: 'General.' },
    ]);
  });
});
