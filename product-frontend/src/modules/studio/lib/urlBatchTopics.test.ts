import { describe, expect, it } from 'vitest';
import { isUrlBatch, topicsForUrlBatch } from './urlBatchTopics';

describe('urlBatchTopics', () => {
  it('keeps a single topic when there are fewer than two URLs', () => {
    expect(topicsForUrlBatch('Noticias del día')).toEqual(['Noticias del día']);
    expect(topicsForUrlBatch('Ver https://a.test')).toEqual([
      'Ver https://a.test',
    ]);
    expect(isUrlBatch('Ver https://a.test')).toBe(false);
  });

  it('splits two or more URLs into one topic each', () => {
    const text = 'https://a.test/x https://b.test/y';
    expect(topicsForUrlBatch(text)).toEqual([
      'https://a.test/x',
      'https://b.test/y',
    ]);
    expect(isUrlBatch(text)).toBe(true);
  });
});
