import { describe, expect, it } from 'vitest';
import { cleanSceneSpec, listOfNumbers, listOfText } from './sceneKind';
import { sceneToStored, storedSceneOf } from './studioScene';

describe('cleanSceneSpec', () => {
  it('keeps only the fields and options the kind accepts', () => {
    expect(
      cleanSceneSpec('cartoon', { character: 'robot', mood: 'angry', speech: '  ¡Hola!  ', props: ['star', 'nope'], chart: 'pie' }),
    ).toEqual({ character: 'robot', speech: '¡Hola!', props: ['star'] });
  });

  it('drops empty text, half-filled stats and caps lists', () => {
    expect(
      cleanSceneSpec('motion-graphics', {
        layout: 'stat',
        headline: '   ',
        stat: { value: '40%', label: '' },
        bullets: ['a', 'b', 'c', 'd', 'e', 'f'],
      }),
    ).toEqual({ layout: 'stat', bullets: ['a', 'b', 'c', 'd', 'e'] });
  });

  it('reads anything that is not an object as empty', () => {
    expect(cleanSceneSpec('diagram', 'bars')).toEqual({});
    expect(cleanSceneSpec('avatar', { presenter: 'portrait', portraitAssetId: -3 })).toEqual({ presenter: 'portrait' });
  });
});

describe('list fields', () => {
  it('splits text on commas, semicolons and lines', () => {
    expect(listOfText('uno, dos;tres\n cuatro ,')).toEqual(['uno', 'dos', 'tres', 'cuatro']);
  });

  it('reads a bare comma as a decimal and comma plus space as a separator', () => {
    expect(listOfNumbers('1,5, 2; 3 x 4')).toEqual([1.5, 2, 3, 4]);
  });
});

describe('stored scenes with a kind', () => {
  it('round-trips the kind and a clean spec, and forgets still', () => {
    const stored = storedSceneOf({ text: 'Hola', kind: 'diagram', spec: { chart: 'line', values: [1, 'x'] } });
    expect(stored).toMatchObject({ kind: 'diagram', spec: { chart: 'line', values: [1] } });
    expect(storedSceneOf({ text: 'Hola', kind: 'still', spec: { layout: 'title' } })).not.toHaveProperty('kind');
    expect(storedSceneOf({ text: 'Hola', kind: 'laser' })).not.toHaveProperty('kind');
    const scene = { id: 'a', text: ' Hola ', backgroundId: null, history: [], kind: 'whiteboard' as const, spec: { headline: ' Idea ' } };
    expect(sceneToStored(scene)).toEqual({ id: 'a', text: 'Hola', backgroundId: null, kind: 'whiteboard', spec: { headline: 'Idea' } });
  });
});
