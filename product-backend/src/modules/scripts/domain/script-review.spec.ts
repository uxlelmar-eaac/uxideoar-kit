import type { ScriptBlock } from './script-blocks';
import { reviewScript } from './script-review';

const block = (overrides: Partial<ScriptBlock> = {}): ScriptBlock => ({
  id: 'b1',
  kind: 'body',
  text: 'Texto corto.',
  factIds: [],
  ...overrides,
});

const words = (count: number) => Array(count).fill('palabra').join(' ');

const kinds = (review: ReturnType<typeof reviewScript>) =>
  review.issues.map(issue => issue.kind);

describe('reviewScript', () => {
  it('warns when the script runs over the target duration', () => {
    const review = reviewScript(
      [block({ kind: 'hook', text: `${words(200)}.` })],
      {
        durationSeconds: 45,
        facts: [],
      },
    );
    expect(kinds(review)).toContain('duration_over');
    expect(review.estimatedSeconds).toBe(80);
  });

  it('flags long sentences, fillers and empty blocks', () => {
    const review = reviewScript(
      [
        block({ id: 'b1', kind: 'hook', text: `${words(30)}.` }),
        block({ id: 'b2', text: 'Básicamente, o sea, es así.' }),
        block({ id: 'b3', kind: 'cta', text: ' ' }),
      ],
      { durationSeconds: 300, facts: [] },
    );
    expect(kinds(review)).toEqual(
      expect.arrayContaining(['long_sentence', 'filler', 'empty_block']),
    );
    expect(review.issues.filter(issue => issue.kind === 'filler')).toHaveLength(
      2,
    );
  });

  it('asks for a cited fact when a block has numbers', () => {
    const facts = [{ id: 'f1', text: 'Mide 30 cm.', verdict: null }];
    const without = reviewScript([block({ text: 'Mide 30 centímetros.' })], {
      durationSeconds: 45,
      facts,
    });
    expect(kinds(without)).toContain('unsupported_claim');
    const cited = reviewScript(
      [block({ text: 'Mide 30 centímetros.', factIds: ['f1'] })],
      {
        durationSeconds: 45,
        facts,
      },
    );
    expect(kinds(cited)).not.toContain('unsupported_claim');
  });

  it('reports facts the research flagged or no longer has', () => {
    const review = reviewScript([block({ factIds: ['f1', 'f2', 'gone'] })], {
      durationSeconds: 45,
      facts: [
        { id: 'f1', text: 'A', verdict: 'unsupported' },
        { id: 'f2', text: 'B', verdict: 'disputed' },
      ],
    });
    const weak = review.issues.filter(issue => issue.kind === 'weak_fact');
    expect(weak.map(issue => issue.severity)).toEqual(['error', 'warning']);
    expect(weak[0].message).toContain('F1');
    expect(kinds(review)).toContain('missing_fact');
  });

  it('suggests a hook and a closing', () => {
    const review = reviewScript([block({ id: 'b1' }), block({ id: 'b2' })], {
      durationSeconds: 45,
      facts: [],
    });
    expect(kinds(review)).toEqual(
      expect.arrayContaining(['missing_hook', 'missing_cta']),
    );
  });
});
