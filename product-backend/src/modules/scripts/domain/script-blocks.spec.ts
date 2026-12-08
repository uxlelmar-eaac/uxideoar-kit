import {
  ScriptRuleError,
  assertScriptBlocks,
  blocksFromNarration,
  parseScriptPublish,
  scriptStats,
  scriptToMarkdown,
  toNarration,
  type ScriptBlock,
} from './script-blocks';

const block = (overrides: Partial<ScriptBlock> = {}): ScriptBlock => ({
  id: 'b1',
  kind: 'body',
  text: 'Texto.',
  factIds: [],
  ...overrides,
});

describe('script blocks', () => {
  it('joins non-empty blocks into one paragraph each', () => {
    expect(
      toNarration([
        block({ id: 'b1', text: ' Uno. ' }),
        block({ id: 'b2', text: '  ' }),
        block({ id: 'b3', text: 'Dos.' }),
      ]),
    ).toBe('Uno.\n\nDos.');
  });

  it('splits an old script into hook, body and closing', () => {
    const blocks = blocksFromNarration(
      'Gancho.\n\nIdea uno\nsigue.\n\nIdea dos.\n\nCierre.',
    );
    expect(blocks.map(item => item.kind)).toEqual([
      'hook',
      'body',
      'body',
      'cta',
    ]);
    expect(blocks[1].text).toBe('Idea uno sigue.');
    expect(blocks.map(item => item.id)).toEqual(['b1', 'b2', 'b3', 'b4']);
  });

  it('keeps a single paragraph as body and two as hook plus body', () => {
    expect(blocksFromNarration('Solo.').map(item => item.kind)).toEqual([
      'body',
    ]);
    expect(blocksFromNarration('A.\n\nB.').map(item => item.kind)).toEqual([
      'hook',
      'body',
    ]);
  });

  it('rejects duplicated ids and malformed blocks', () => {
    expect(() => assertScriptBlocks([block(), block()])).toThrow(
      ScriptRuleError,
    );
    expect(() =>
      assertScriptBlocks([{ id: 'b1', kind: 'intro', text: '' }]),
    ).toThrow(ScriptRuleError);
  });

  it('rejects a script longer than the renderer accepts', () => {
    const long = Array.from({ length: 6 }, (_, index) =>
      block({ id: `b${index}`, text: 'x'.repeat(3900) }),
    );
    expect(() => assertScriptBlocks(long)).toThrow('20000');
  });

  it('measures words and narration seconds', () => {
    const stats = scriptStats([
      block({ text: Array(150).fill('palabra').join(' ') }),
    ]);
    expect(stats).toEqual({ wordCount: 150, estimatedSeconds: 60 });
  });

  it('adds the # to hashtags', () => {
    expect(
      parseScriptPublish({
        title: 'T',
        description: 'D',
        hashtags: ['ajolote', '#ciencia'],
      })?.hashtags,
    ).toEqual(['#ajolote', '#ciencia']);
  });

  it('exports markdown with kinds, cited facts and publish copy', () => {
    const markdown = scriptToMarkdown({
      title: 'Ajolotes',
      blocks: [
        block({ id: 'b1', kind: 'hook', text: '¿Sabías?' }),
        block({ id: 'b2', text: 'Regenera.', factIds: ['f2'] }),
      ],
      facts: [
        { id: 'f1', text: 'Vive en Xochimilco.' },
        { id: 'f2', text: 'Regenera su corazón.' },
      ],
      publish: {
        title: 'El ajolote',
        description: 'Un video.',
        hashtags: ['#ajolote'],
      },
    });
    expect(markdown).toContain('## Gancho');
    expect(markdown).toContain('## Desarrollo [F2]');
    expect(markdown).toContain('- F2: Regenera su corazón.');
    expect(markdown).not.toContain('Xochimilco');
    expect(markdown).toContain('#ajolote');
  });
});
