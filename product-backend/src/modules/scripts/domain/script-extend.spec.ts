import type { ScriptBlock } from './script-blocks';
import { buildExtendPrompt, mergeExtension } from './script-extend';

const block = (
  id: string,
  kind: ScriptBlock['kind'],
  text: string,
): ScriptBlock => ({
  id,
  kind,
  text,
  factIds: [],
});

describe('script extension', () => {
  it('asks only for the missing words and numbers the current blocks', () => {
    const prompt = buildExtendPrompt({
      title: 'Ajolotes',
      tone: 'cercano',
      blocks: [block('b1', 'hook', '¿Sabías?'), block('b2', 'cta', 'Sígueme.')],
      facts: [{ id: 'f1', text: 'Regenera el corazón.' }],
      currentSeconds: 60,
      targetSeconds: 120,
    });
    expect(prompt.user).toContain('unas 150 palabras');
    expect(prompt.user).toContain('[1] (hook) ¿Sabías?');
    expect(prompt.user).toContain('F1. Regenera el corazón.');
  });

  it('inserts new body blocks before the closing with fresh ids', () => {
    const merged = mergeExtension(
      [
        block('b1', 'hook', 'Gancho.'),
        block('b3', 'body', 'Idea.'),
        block('b2', 'cta', 'Cierre.'),
      ],
      [block('b1', 'hook', 'Nueva idea.'), block('b2', 'body', ' ')],
    );
    expect(merged.map(item => [item.id, item.kind])).toEqual([
      ['b1', 'hook'],
      ['b3', 'body'],
      ['b4', 'body'],
      ['b2', 'cta'],
    ]);
  });

  it('appends at the end when there is no closing block', () => {
    const merged = mergeExtension(
      [block('b1', 'body', 'Idea.')],
      [block('b1', 'body', 'Otra.')],
    );
    expect(merged.map(item => item.id)).toEqual(['b1', 'b2']);
  });
});
