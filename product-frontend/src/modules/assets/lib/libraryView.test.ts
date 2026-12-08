import { describe, expect, it } from 'vitest';
import type { AssetUsage, LibraryAsset } from '../api/assets.api';
import { filterAssets, groupAssets, parseTags, sortAssets, topTags } from './libraryView';

const use = (projectTitle: string, extra: Partial<AssetUsage> = {}): AssetUsage => ({
  kind: 'storyboard',
  id: 'board-1',
  title: 'Storyboard',
  detail: 'Escena 1',
  projectId: projectTitle.toLowerCase(),
  projectTitle,
  ...extra,
});

const asset = (id: number, extra: Partial<LibraryAsset> = {}): LibraryAsset => ({
  id,
  kind: 'IMAGE',
  name: `archivo-${id}.png`,
  title: `Archivo ${id}`,
  customTitle: false,
  origin: 'upload',
  favorite: false,
  tags: [],
  folderId: null,
  mimeType: 'image/png',
  byteSize: 1000 * id,
  createdAt: `2026-11-0${id}T10:00:00.000Z`,
  url: `/assets/${id}`,
  prompt: null,
  autoTags: [],
  usage: [],
  duplicateOf: null,
  ...extra,
});

const all = { place: { type: 'all' as const }, kind: 'all' as const, query: '', tag: null };

describe('filterAssets', () => {
  const library = [
    asset(1, { title: 'Bosque Nocturno', prompt: 'Un bosque de noche con luciérnagas', origin: 'ai_image' }),
    asset(2, { kind: 'AUDIO', mimeType: 'audio/mpeg', origin: 'voice', usage: [use('Documental')] }),
    asset(3, { favorite: true, tags: ['portada'], folderId: 'f1', duplicateOf: 1 }),
  ];

  it('busca sin tildes en título, prompt y uso', () => {
    expect(filterAssets(library, { ...all, query: 'luciernagas' }).map(a => a.id)).toEqual([1]);
    expect(filterAssets(library, { ...all, query: 'documental' }).map(a => a.id)).toEqual([2]);
  });

  it('filtra por vista, tipo y etiqueta', () => {
    expect(filterAssets(library, { ...all, place: { type: 'favorites' } }).map(a => a.id)).toEqual([3]);
    expect(filterAssets(library, { ...all, place: { type: 'unused' } }).map(a => a.id)).toEqual([1, 3]);
    expect(filterAssets(library, { ...all, place: { type: 'duplicates' } }).map(a => a.id)).toEqual([3]);
    expect(filterAssets(library, { ...all, place: { type: 'folder', folderId: 'f1' } }).map(a => a.id)).toEqual([3]);
    expect(filterAssets(library, { ...all, place: { type: 'origin', origin: 'voice' } }).map(a => a.id)).toEqual([2]);
    expect(filterAssets(library, { ...all, kind: 'audio' }).map(a => a.id)).toEqual([2]);
    expect(filterAssets(library, { ...all, tag: 'portada' }).map(a => a.id)).toEqual([3]);
  });
});

describe('sortAssets', () => {
  it('pone favoritos primero y luego el orden elegido', () => {
    const list = [asset(1), asset(2, { favorite: true }), asset(3)];
    expect(sortAssets(list, 'newest').map(a => a.id)).toEqual([2, 3, 1]);
    expect(sortAssets(list, 'oldest').map(a => a.id)).toEqual([2, 1, 3]);
    expect(sortAssets(list, 'size').map(a => a.id)).toEqual([2, 3, 1]);
  });
});

describe('groupAssets', () => {
  it('agrupa por proyecto y deja «Sin usar» al final', () => {
    const list = [asset(1), asset(2, { usage: [use('Zeta')] }), asset(3, { usage: [use('Alfa')] })];
    expect(groupAssets(list, 'project').map(s => s.label)).toEqual(['Alfa', 'Zeta', 'Sin usar']);
  });

  it('agrupa por origen en el orden fijo', () => {
    const list = [asset(1), asset(2, { origin: 'voice' }), asset(3, { origin: 'ai_image' })];
    expect(groupAssets(list, 'origin').map(s => s.key)).toEqual(['ai_image', 'voice', 'upload']);
  });

  it('agrupa por carpeta con «Sin carpeta» al final', () => {
    const list = [asset(1), asset(2, { folderId: 'f1' })];
    const sections = groupAssets(list, 'folder', [{ id: 'f1', name: 'Fondos', count: 1, createdAt: '' }]);
    expect(sections.map(s => s.label)).toEqual(['Fondos', 'Sin carpeta']);
  });
});

describe('topTags y parseTags', () => {
  it('solo sugiere etiquetas repetidas, las más usadas primero', () => {
    const list = [
      asset(1, { tags: ['bosque'], autoTags: ['noche'] }),
      asset(2, { autoTags: ['bosque', 'noche'] }),
      asset(3, { autoTags: ['bosque', 'mar'] }),
    ];
    expect(topTags(list)).toEqual(['bosque', 'noche']);
  });

  it('normaliza y quita repetidas', () => {
    expect(parseTags(' Bosque,  noche  oscura, bosque ,')).toEqual(['bosque', 'noche oscura']);
  });
});
