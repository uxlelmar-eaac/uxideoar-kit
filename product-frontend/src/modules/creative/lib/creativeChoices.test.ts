import { describe, expect, it } from 'vitest';
import type { Vertical, VideoTemplate } from '../api/creative.api';
import { citedNumbers, durationLabel, templatesFor } from './creativeChoices';

const template = (id: string) => ({ id }) as VideoTemplate;

describe('creative choices', () => {
  it('puts the niche templates first and marks them', () => {
    const vertical = { recommendedTemplates: ['clase-5-min'] } as unknown as Vertical;
    const list = templatesFor(vertical, [template('reel-30-60'), template('clase-5-min')]);
    expect(list.map((item) => [item.id, item.recommended])).toEqual([
      ['clase-5-min', true],
      ['reel-30-60', false],
    ]);
  });

  it('labels durations', () => {
    expect(durationLabel(45)).toBe('45 s');
    expect(durationLabel(300)).toBe('5 min');
    expect(durationLabel(150)).toBe('2 min 30 s');
  });

  it('reads citation marks', () => {
    expect(citedNumbers('Uno [2]. Dos [1, 3]. Tres [2].')).toEqual([1, 2, 3]);
    expect(citedNumbers('Sin citas.')).toEqual([]);
  });
});
