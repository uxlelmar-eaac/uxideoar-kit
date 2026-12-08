import { describe, expect, it } from 'vitest';
import type { Avatar } from '../api/avatars.api';
import { costByRoute } from './avatarCost';

describe('costByRoute', () => {
  it('adds the spend of every shot by route and skips uploads without cost', () => {
    const shots = [
      { provider: 'openai', costUsd: 0.04, attempts: 1 },
      { provider: 'openai', costUsd: 0.08, attempts: 2 },
      { provider: 'gemini', costUsd: 0.067, attempts: 1 },
      { provider: 'upload', costUsd: null, attempts: 1 },
      { provider: null, costUsd: null, attempts: 0 },
    ] as unknown as Avatar['shots'];

    const lines = costByRoute({ shots });

    expect(lines.map(line => line.route)).toEqual(['openai', 'gemini']);
    expect(lines[0]).toMatchObject({ images: 3 });
    expect(lines[0].usd).toBeCloseTo(0.12);
  });
});
