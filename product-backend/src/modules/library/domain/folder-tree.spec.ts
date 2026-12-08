import {
  createsFolderCycle,
  normalizeFolderName,
  sameFolderName,
} from './folder-tree';
import { parseLibrarySection } from './library-section';

describe('library folder tree', () => {
  const folders = [
    { id: 'a', parentId: null },
    { id: 'b', parentId: 'a' },
    { id: 'c', parentId: 'b' },
  ];

  it('refuses to move a folder under itself or one of its descendants', () => {
    expect(createsFolderCycle(folders, 'a', 'a')).toBe(true);
    expect(createsFolderCycle(folders, 'a', 'c')).toBe(true);
  });

  it('allows moving a folder to the root or beside its parent', () => {
    expect(createsFolderCycle(folders, 'c', null)).toBe(false);
    expect(createsFolderCycle(folders, 'c', 'a')).toBe(false);
  });

  it('normalizes names and compares siblings without case', () => {
    expect(normalizeFolderName('  Ideas   de  promo ')).toBe('Ideas de promo');
    expect(sameFolderName('Ideas', ' ideas ')).toBe(true);
  });

  it('maps the path segment to its table and rejects unknown sections', () => {
    expect(parseLibrarySection('brand-kits')).toMatchObject({
      table: 'brand_kits',
      labelColumn: 'name',
    });
    expect(() => parseLibrarySection('users')).toThrow();
  });
});
