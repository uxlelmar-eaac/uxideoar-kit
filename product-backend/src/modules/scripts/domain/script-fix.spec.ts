import type { ScriptBlock } from './script-blocks';
import type { ReviewIssue } from './script-review';
import { buildFixPrompt, collectFixProblems } from './script-fix';

const blocks: ScriptBlock[] = [
  { id: 'b1', kind: 'hook', text: 'Gancho.', factIds: [] },
  { id: 'b7', kind: 'body', text: 'Una frase muy larga.', factIds: [] },
];

const issue = (overrides: Partial<ReviewIssue>): ReviewIssue => ({
  id: 'i',
  kind: 'long_sentence',
  severity: 'warning',
  blockId: 'b7',
  message: 'Frase de 34 palabras.',
  ...overrides,
});

describe('script fix', () => {
  it('joins model notes with block warnings and skips whole-script warnings', () => {
    const problems = collectFixProblems(
      blocks,
      [
        { blockId: 'b1', note: 'Gancho genérico.' },
        { blockId: null, note: 'Falta ritmo.' },
      ],
      [
        issue({}),
        issue({ kind: 'duration_under', blockId: null, message: 'Corto.' }),
        issue({ severity: 'info', message: 'Info.' }),
      ],
    );
    expect(problems).toEqual([
      { blockNumber: 1, text: 'Gancho genérico.' },
      { blockNumber: null, text: 'Falta ritmo.' },
      { blockNumber: 2, text: 'Frase de 34 palabras.' },
    ]);
  });

  it('lists each problem with its block number', () => {
    const prompt = buildFixPrompt({
      blocks,
      facts: [],
      problems: [{ blockNumber: 2, text: 'Frase larga.' }],
    });
    expect(prompt.user).toContain('- Bloque 2: Frase larga.');
    expect(prompt.user).toContain('"changes"');
  });
});
