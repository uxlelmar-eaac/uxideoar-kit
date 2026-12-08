import { describe, expect, it } from 'vitest';
import { DURATION_OPTIONS, shortenSuggestion } from './scriptLabels';

describe('DURATION_OPTIONS', () => {
  it('starts at a 10 s promo, the shortest length the backend accepts', () => {
    expect(DURATION_OPTIONS[0]).toBe(10);
    expect(DURATION_OPTIONS).toContain(15);
  });
});

describe('shortenSuggestion', () => {
  it('never asks a short script to grow', () => {
    expect(shortenSuggestion(60)).toBe('Acórtalo para que dure 30 segundos');
    expect(shortenSuggestion(30)).toBe('Acórtalo para que dure 15 segundos');
    expect(shortenSuggestion(10)).toBe('Ajústalo para que quepa en 10 segundos');
  });
});
