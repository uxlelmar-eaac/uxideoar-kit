import { describe, expect, it } from 'vitest';
import type { LibraryFolder } from '../api/library.api';
import { descendantIds, folderTree, itemsInPlace, parsePlace, placeCounts, serializePlace, validPlace } from './libraryPlaces';

const folder = (id: string, name: string, parentId: string | null = null): LibraryFolder => ({
  id,
  name,
  parentId,
  itemCount: 0,
});

const folders = [folder('b', 'Biología'), folder('a', 'Astronomía'), folder('c', 'Células', 'b'), folder('d', 'ADN', 'c')];
const items = [{ id: '1' }, { id: '2' }, { id: '3' }, { id: '4' }];
const placements = { '1': 'b', '2': 'd', '3': 'a' };

describe('libraryPlaces', () => {
  it('orders folders parent first, alphabetically, with depth', () => {
    expect(folderTree(folders).map(({ folder: f, depth }) => `${depth}:${f.name}`)).toEqual([
      '0:Astronomía',
      '0:Biología',
      '1:Células',
      '2:ADN',
    ]);
  });

  it('treats a folder whose parent is unknown as top level', () => {
    expect(folderTree([folder('x', 'Huérfana', 'gone')])).toEqual([{ folder: folder('x', 'Huérfana', 'gone'), depth: 0 }]);
  });

  it('collects a folder and all its descendants', () => {
    expect([...descendantIds(folders, 'b')].sort()).toEqual(['b', 'c', 'd']);
  });

  it('filters items by place, including subfolders', () => {
    expect(itemsInPlace(items, { kind: 'all' }, folders, placements)).toHaveLength(4);
    expect(itemsInPlace(items, { kind: 'unfiled' }, folders, placements).map((i) => i.id)).toEqual(['4']);
    expect(itemsInPlace(items, { kind: 'folder', id: 'b' }, folders, placements).map((i) => i.id)).toEqual(['1', '2']);
    expect(itemsInPlace(items, { kind: 'folder', id: 'c' }, folders, placements).map((i) => i.id)).toEqual(['2']);
  });

  it('counts items per folder and unfiled', () => {
    expect(placeCounts(items, folders, placements)).toEqual({ unfiled: 1, byFolder: { a: 1, b: 2, c: 1, d: 1 } });
  });

  it('round-trips and validates stored places', () => {
    expect(parsePlace(serializePlace({ kind: 'folder', id: 'c' }))).toEqual({ kind: 'folder', id: 'c' });
    expect(parsePlace('unfiled')).toEqual({ kind: 'unfiled' });
    expect(parsePlace(null)).toEqual({ kind: 'all' });
    expect(validPlace({ kind: 'folder', id: 'zz' }, folders)).toEqual({ kind: 'all' });
  });
});
