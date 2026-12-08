import { describe, expect, it } from 'vitest';
import { scenesReducer } from './scenesReducer';
import { MAX_SCENES, type StudioScene } from './studioScene';

const scene = (id: string, patch: Partial<StudioScene> = {}): StudioScene => ({
  id,
  text: id,
  backgroundId: null,
  history: [],
  ...patch,
});

const board = (): StudioScene[] => [
  scene('a', { backgroundId: 1, history: [1], durationSeconds: 4 }),
  scene('b', { backgroundId: 2, history: [2], motion: 'panLeft' }),
  scene('c'),
];

describe('scenesReducer', () => {
  it('splits the script on blank lines', () => {
    const next = scenesReducer(null, { type: 'splitFromScript', script: 'Uno\nsigue\n\nDos' });
    expect(next?.map(item => item.text)).toEqual(['Uno sigue', 'Dos']);
    expect(new Set(next?.map(item => item.id)).size).toBe(2);
  });

  it('reorders whole scenes, so stills and settings travel with them', () => {
    const next = scenesReducer(board(), { type: 'reorder', from: 0, to: 2 })!;
    expect(next.map(item => item.id)).toEqual(['b', 'c', 'a']);
    expect(next[2]).toMatchObject({ backgroundId: 1, durationSeconds: 4 });
    expect(next[0]).toMatchObject({ backgroundId: 2, motion: 'panLeft' });
  });

  it('removes the chosen scene and never the last one', () => {
    const next = scenesReducer(board(), { type: 'remove', id: 'b' })!;
    expect(next.map(item => item.id)).toEqual(['a', 'c']);
    expect(next[0].backgroundId).toBe(1);
    expect(scenesReducer([scene('a')], { type: 'remove', id: 'a' })).toHaveLength(1);
  });

  it('splits a scene at the cursor; the new half keeps the look but not the length', () => {
    const start = [scene('a', { text: 'Hola mundo', backgroundId: 1, history: [1], durationSeconds: 6, motion: 'zoomOut' })];
    const next = scenesReducer(start, { type: 'split', id: 'a', at: 4 })!;
    expect(next.map(item => item.text)).toEqual(['Hola', 'mundo']);
    expect(next[0]).toMatchObject({ id: 'a', durationSeconds: 6 });
    expect(next[1]).toMatchObject({ backgroundId: 1, motion: 'zoomOut', history: [1] });
    expect(next[1].durationSeconds).toBeUndefined();
    expect(next[1].id).not.toBe('a');
  });

  it('does not split at the edges', () => {
    const start = [scene('a', { text: 'Hola' })];
    expect(scenesReducer(start, { type: 'split', id: 'a', at: 0 })).toBe(start);
    expect(scenesReducer(start, { type: 'split', id: 'a', at: 4 })).toBe(start);
  });

  it('merges with the next scene, joining text and history', () => {
    const next = scenesReducer(board(), { type: 'mergeWithNext', id: 'a' })!;
    expect(next).toHaveLength(2);
    expect(next[0]).toMatchObject({ id: 'a', text: 'a b', backgroundId: 1, history: [1, 2] });
    expect(next[0].durationSeconds).toBeUndefined();
  });

  it('duplicates a scene right after it with a new id', () => {
    const next = scenesReducer(board(), { type: 'duplicate', id: 'b' })!;
    expect(next.map(item => item.text)).toEqual(['a', 'b', 'b', 'c']);
    expect(next[2]).toMatchObject({ backgroundId: 2, motion: 'panLeft' });
    expect(next[2].id).not.toBe('b');
  });

  it('caps the storyboard at the maximum number of scenes', () => {
    const full = Array.from({ length: MAX_SCENES }, (_, index) => scene(`s${index}`));
    expect(scenesReducer(full, { type: 'add' })).toBe(full);
    expect(scenesReducer(full, { type: 'duplicate', id: 's0' })).toBe(full);
  });

  it('adds a new scene after the selected one', () => {
    const next = scenesReducer(board(), { type: 'add', afterId: 'a' })!;
    expect(next.map(item => item.text)).toEqual(['a', '', 'b', 'c']);
  });

  it('records every chosen still in the scene history', () => {
    let next = scenesReducer(board(), { type: 'setBackground', id: 'c', assetId: 5 })!;
    next = scenesReducer(next, { type: 'setBackground', id: 'c', assetId: 6 })!;
    next = scenesReducer(next, { type: 'setBackground', id: 'c', assetId: 5 })!;
    expect(next[2]).toMatchObject({ backgroundId: 5, history: [5, 6] });
    next = scenesReducer(next, { type: 'setBackground', id: 'c', assetId: null })!;
    expect(next[2]).toMatchObject({ backgroundId: null, history: [5, 6] });
  });

  it('uses the first variant and keeps all of them', () => {
    const next = scenesReducer(board(), { type: 'addVariants', id: 'c', assetIds: [7, 8, 9] })!;
    expect(next[2]).toMatchObject({ backgroundId: 7, history: [7, 8, 9] });
  });

  it('applies server stills by id without touching text edited meanwhile', () => {
    const start = board().map(item => (item.id === 'c' ? { ...item, text: 'editado' } : item));
    const next = scenesReducer(start, {
      type: 'applyImages',
      scenes: [{ id: 'c', text: 'viejo', backgroundId: 11, history: [11] }],
    })!;
    expect(next[2]).toMatchObject({ text: 'editado', backgroundId: 11, history: [11] });
  });

  it('distributes photos round robin', () => {
    const next = scenesReducer(board(), { type: 'distributePhotos', assetIds: [20, 21] })!;
    expect(next.map(item => item.backgroundId)).toEqual([20, 21, 20]);
  });
});
