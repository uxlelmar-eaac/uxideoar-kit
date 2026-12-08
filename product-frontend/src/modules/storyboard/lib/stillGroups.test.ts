import { describe, expect, it } from 'vitest';
import { groupStillsByStoryboard, sceneLabel, stillDisplayName, type GroupableStill } from './stillGroups';

const still = (id: number, usage: GroupableStill['usage'] = [], title?: string): GroupableStill => ({
  id,
  name: `Background illustration ${id}.png`,
  title,
  url: `/assets/${id}`,
  createdAt: '2026-11-13T00:00:00Z',
  usage,
});
const use = (boardId: string, sceneNumber: number, variant = false) => ({
  kind: 'storyboard',
  id: boardId,
  title: boardId === 'b1' ? 'Abraham' : 'Ajolote',
  detail: variant ? `Variante escena ${sceneNumber}` : `Escena ${sceneNumber}`,
  variant,
  sceneNumber,
});

describe('groupStillsByStoryboard', () => {
  it('groups by storyboard in list order, scenes ascending, image on screen before variants', () => {
    const groups = groupStillsByStoryboard(
      [
        still(1, [use('b2', 1)]),
        still(2, [use('b1', 3, true)]),
        still(3, [use('b1', 3)]),
        still(4, [use('b1', 1)]),
        still(5, [{ kind: 'brand', id: 'k1', title: 'Marca', detail: 'Logo' }]),
        still(6),
      ],
      ['b1', 'b2'],
    );
    expect(groups.storyboards.map((board) => board.storyboardTitle)).toEqual(['Abraham', 'Ajolote']);
    const [abraham] = groups.storyboards;
    expect(abraham.scenes.map((scene) => scene.sceneNumber)).toEqual([1, 3]);
    expect(abraham.scenes[1].stills.map((entry) => [entry.still.id, entry.label])).toEqual([
      [3, 'Escena 03'],
      [2, 'Escena 03 · Variante'],
    ]);
    expect(abraham.stillCount).toBe(3);
    expect(groups.loose.map((item) => item.id)).toEqual([5, 6]);
  });

  it('reads the scene from the detail when an older server sends no number', () => {
    const groups = groupStillsByStoryboard([still(1, [{ kind: 'storyboard', id: 'b1', title: 'A', detail: 'Escena 12' }])]);
    expect(groups.storyboards[0].scenes[0].sceneNumber).toBe(12);
  });

  it('names stills by their title and falls back to the file name', () => {
    expect(stillDisplayName(still(1, [], 'Abraham · Escena 02'))).toBe('Abraham · Escena 02');
    expect(stillDisplayName(still(1))).toBe('Background illustration 1.png');
    expect(sceneLabel(4)).toBe('Escena 04');
  });
});
