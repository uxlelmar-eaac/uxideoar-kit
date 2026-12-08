import { describe, expect, it } from 'vitest';
import {
  buildSceneChatReference,
  sceneSpanSeconds,
} from './buildSceneChatReference';

describe('buildSceneChatReference', () => {
  it('builds a labeled scene reference for the agent chat', () => {
    const ref = buildSceneChatReference({
      index: 1,
      text: 'Segunda idea del video',
      startSeconds: 5,
      endSeconds: 10,
    });
    expect(ref.label).toContain('Escena 2');
    expect(ref.text).toMatch(/escena 2/);
    expect(ref.text).toMatch(/0:05 a 0:10/);
  });
});

describe('sceneSpanSeconds', () => {
  it('accumulates the seconds of the scenes before it', () => {
    expect(sceneSpanSeconds([3, 5], 1)).toEqual({
      startSeconds: 3,
      endSeconds: 8,
    });
  });
});
