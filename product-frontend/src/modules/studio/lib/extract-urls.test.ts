import { describe, expect, it } from 'vitest';
import { countUrls, extractUrls } from './extract-urls';

describe('extractUrls', () => {
  it('dedupes and trims punctuation', () => {
    expect(
      extractUrls('https://a.test/x. https://b.test/y! https://a.test/x'),
    ).toEqual(['https://a.test/x', 'https://b.test/y']);
  });

  it('counts unique URLs', () => {
    expect(countUrls('no links')).toBe(0);
    expect(countUrls('https://a.test https://b.test')).toBe(2);
  });
});
