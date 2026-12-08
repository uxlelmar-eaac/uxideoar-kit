import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import type { AssetRecord } from '../infrastructure/asset.repository';
import { AssetLibraryService } from './asset-library.service';
import type { AssetUsage } from './asset-usage.reader';

const record = (id: number, overrides: Partial<AssetRecord> = {}): AssetRecord => ({
  id,
  kind: 'IMAGE',
  name: `foto ${id}.png`,
  mimeType: 'image/png',
  byteSize: 100,
  storedPath: `1/${id}.png`,
  origin: 'upload',
  prompt: null,
  title: null,
  favorite: false,
  tags: [],
  folderId: null,
  checksum: `sum-${id}`,
  createdAt: new Date(Date.UTC(2026, 10, 13, 0, id)),
  ...overrides,
});

const scene = (detail: string, variant = false): AssetUsage => ({
  kind: 'storyboard',
  id: 'sb-1',
  title: 'Dios prueba a Abraham',
  detail,
  variant,
  projectId: 'p-1',
  projectTitle: 'Génesis',
});

const build = (rows: AssetRecord[], usage = new Map<number, AssetUsage[]>()) => {
  const repository = {
    listForUser: jest.fn(async () => rows),
    findForUser: jest.fn(async (_user: number, id: number) => rows.find((row) => row.id === id) ?? null),
    findManyForUser: jest.fn(async (_user: number, ids: number[]) => rows.filter((row) => ids.includes(row.id))),
    update: jest.fn(async (_user: number, id: number, changes: Partial<AssetRecord>) =>
      Object.assign(rows.find((row) => row.id === id)!, changes),
    ),
    updateMany: jest.fn(async (_user: number, ids: number[]) => ids.length),
    readFile: jest.fn(async () => Buffer.from('same')),
    setChecksum: jest.fn(async () => undefined),
  };
  const folders = {
    listForOwner: jest.fn(async () => [{ id: 'f-1', name: 'Fondos', createdAt: new Date(0), count: 2 }]),
    findForOwner: jest.fn(async (_owner: number, id: string) => (id === 'f-1' ? { id } : null)),
    findByName: jest.fn(async (_owner: number, name: string) => (name.toLowerCase() === 'fondos' ? { id: 'f-1' } : null)),
    create: jest.fn(async (_owner: number, name: string) => ({ id: 'f-2', name, createdAt: new Date(0), count: 0 })),
    rename: jest.fn(async () => true),
    remove: jest.fn(async () => false),
  };
  const assets = { remove: jest.fn(async () => undefined) };
  const service = new AssetLibraryService(
    repository as never,
    folders as never,
    { forOwner: jest.fn(async () => usage) } as never,
    assets as never,
  );
  return { service, repository, folders, assets };
};

describe('AssetLibraryService.list', () => {
  it('names a generated still after the scene that uses it, and tags it', async () => {
    const prompt = 'Background illustration for Génesis. Scene: Abraham climbs the mountain. No text';
    const { service } = build(
      [record(1, { origin: 'ai_image', prompt, name: 'Background illustration for Génesis.png' })],
      new Map([[1, [scene('Escena 2')]]]),
    );
    const [asset] = await service.list(1);
    expect(asset.title).toBe('Dios prueba a Abraham · Escena 02');
    expect(asset.autoTags).toEqual(expect.arrayContaining(['ia', 'abraham', 'mountain']));
    expect(asset.usage).toHaveLength(1);
  });

  it('names variants and clips with the same storyboard and scene convention', async () => {
    const { service } = build(
      [record(1, { origin: 'ai_image' }), record(2, { origin: 'ai_clip', kind: 'VIDEO' }), record(3, { origin: 'ai_image' })],
      new Map([
        [1, [{ ...scene('Variante escena 4', true), sceneNumber: 4 }]],
        [2, [{ ...scene('Clip de escena 12'), sceneNumber: 12 }]],
        [3, [scene('Escena 1')]],
      ]),
    );
    const titles = (await service.list(1)).map((asset) => asset.title);
    expect(titles).toEqual([
      'Dios prueba a Abraham · Escena 04 · Variante',
      'Dios prueba a Abraham · Escena 12 · Clip',
      'Dios prueba a Abraham · Escena 01',
    ]);
  });

  it('tags an old still without prompt from the project it illustrates', async () => {
    const { service } = build(
      [record(1, { origin: 'ai_image', prompt: null, name: 'Background illustration for a short vide.jpg' })],
      new Map([[1, [scene('Escena 1')]]]),
    );
    const [asset] = await service.list(1);
    expect(asset.autoTags).toEqual(['ia', 'génesis']);
  });

  it('keeps the name the user gave and reads old files origin from their name or use', async () => {
    const { service } = build(
      [
        record(1, { title: 'Mi monte', origin: 'ai_image' }),
        record(2, { kind: 'AUDIO', name: 'musica-epica.mp3' }),
        record(3, { kind: 'AUDIO', name: 'grabacion.mp3' }),
      ],
      new Map([[3, [{ ...scene('Toma de voz'), kind: 'audio' as const }]]]),
    );
    const [mine, music, take] = await service.list(1);
    expect(mine.title).toBe('Mi monte');
    expect(mine.customTitle).toBe(true);
    expect(music.origin).toBe('music');
    expect(take.origin).toBe('voice');
  });

  it('flags repeats against the oldest copy and hashes files that had no checksum', async () => {
    const { service, repository } = build([record(3, { checksum: null }), record(2, { checksum: null }), record(1, { checksum: 'other' })]);
    const [newest, middle, oldest] = await service.list(1);
    expect(repository.setChecksum).toHaveBeenCalledTimes(2);
    expect(middle.duplicateOf).toBeNull();
    expect(newest.duplicateOf).toBe(2);
    expect(oldest.duplicateOf).toBeNull();
  });
});

describe('AssetLibraryService edits', () => {
  it('moves only into the user folders', async () => {
    const { service } = build([record(1)]);
    await expect(service.update(1, 1, { folderId: 'f-1' })).resolves.toMatchObject({ folderId: 'f-1' });
    await expect(service.update(1, 1, { folderId: 'ajena' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update(1, 9, { favorite: true })).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.update(1, 1, { favorite: 'sí' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('tags, untags and deletes in bulk only the user files', async () => {
    const rows = [record(1, { tags: ['cielo'] }), record(2)];
    const { service, assets } = build(rows);
    await service.bulk(1, { ids: [1, 2], action: 'tag', tags: ['Monte'] });
    expect(rows.map((row) => row.tags)).toEqual([['cielo', 'monte'], ['monte']]);
    await service.bulk(1, { ids: [1], action: 'untag', tags: ['cielo'] });
    expect(rows[0].tags).toEqual(['monte']);
    await expect(service.bulk(1, { ids: [2, 99], action: 'delete' })).resolves.toEqual({ affected: 1 });
    expect(assets.remove).toHaveBeenCalledWith(1, 2);
  });

  it('refuses a repeated folder name and a folder that is not there', async () => {
    const { service } = build([]);
    await expect(service.createFolder(1, 'FONDOS')).rejects.toBeInstanceOf(ConflictException);
    await expect(service.createFolder(1, 'Voces')).resolves.toMatchObject({ id: 'f-2', name: 'Voces', count: 0 });
    await expect(service.removeFolder(1, 'f-9')).rejects.toBeInstanceOf(NotFoundException);
  });
});
