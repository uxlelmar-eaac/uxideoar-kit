import { describe, expect, it } from 'vitest';
import {
  activeSceneIndexAt,
  buildSceneTimeSpans,
  distributeSceneSeconds,
  estimateDurationSeconds,
  sceneSecondsFor,
} from './sceneTiming';

describe('sceneTiming (same rule as the render)', () => {
  it('estimates length from the word count, between 5 and 120 s', () => {
    expect(estimateDurationSeconds('uno dos')).toBe(5);
    expect(estimateDurationSeconds(Array.from({ length: 150 }, () => 'p').join(' '))).toBe(60);
    expect(estimateDurationSeconds(Array.from({ length: 1000 }, () => 'p').join(' '))).toBe(120);
  });

  it('splits time by text length and gives the remainder to the last scene', () => {
    expect(distributeSceneSeconds([{ text: 'aaaa' }, { text: 'aaaaaaaaaaaa' }], 10)).toEqual([2, 8]);
  });

  it('keeps the seconds the user set on a scene', () => {
    expect(distributeSceneSeconds([{ text: 'aa', durationSeconds: 9 }, { text: 'aa' }], 10)).toEqual([9, 5]);
  });

  it('uses the narration length when there is one', () => {
    expect(sceneSecondsFor([{ text: 'aa' }, { text: 'aa' }], 11.2)).toEqual([6, 6]);
    expect(sceneSecondsFor([{ text: 'aa' }, { text: 'aa' }])).toEqual([2, 3]);
  });

  it('builds contiguous spans and finds the active one', () => {
    const spans = buildSceneTimeSpans([4, 4]);
    expect(spans[1]).toEqual({ index: 1, startSeconds: 4, endSeconds: 8, durationSeconds: 4 });
    expect(activeSceneIndexAt(spans, 3.9)).toBe(0);
    expect(activeSceneIndexAt(spans, 4)).toBe(1);
    expect(activeSceneIndexAt(spans, 99)).toBe(1);
  });
});
