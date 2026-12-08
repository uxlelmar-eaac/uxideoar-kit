import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { LibraryFolderRepository } from '../infrastructure/library-folder.repository';
import { LibraryFoldersService } from './library-folders.service';

const folders = [
  { id: 'f-ideas', name: 'Ideas', parentId: null, itemCount: 1 },
  { id: 'f-promo', name: 'Promo', parentId: 'f-ideas', itemCount: 0 },
];

describe('LibraryFoldersService', () => {
  let repository: Record<keyof LibraryFolderRepository, jest.Mock>;
  let service: LibraryFoldersService;

  beforeEach(() => {
    repository = {
      listFolders: jest.fn().mockResolvedValue(folders),
      listPlacements: jest
        .fn()
        .mockResolvedValue([{ id: 'r-1', folderId: 'f-ideas' }]),
      createFolder: jest.fn((_o, _s, name: string, parentId: string | null) =>
        Promise.resolve({ id: 'new', name, parentId, itemCount: 0 }),
      ),
      updateFolder: jest.fn().mockResolvedValue(1),
      deleteFolder: jest.fn().mockResolvedValue(undefined),
      itemFolder: jest.fn().mockResolvedValue(null),
      itemExists: jest.fn().mockResolvedValue(true),
      setItemFolder: jest.fn().mockResolvedValue(1),
      renameItem: jest.fn().mockResolvedValue(1),
    };
    service = new LibraryFoldersService(
      repository as unknown as LibraryFolderRepository,
    );
  });

  it('lists folders with a map of where each item is filed', async () => {
    await expect(service.list(7, 'research')).resolves.toEqual({
      folders,
      placements: { 'r-1': 'f-ideas' },
    });
    expect(repository.listFolders).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ table: 'research' }),
    );
  });

  it('creates a nested folder with a normalized name', async () => {
    const created = await service.create(
      7,
      'scripts',
      '  Borradores   cortos ',
      'f-ideas',
    );
    expect(created).toMatchObject({
      name: 'Borradores cortos',
      parentId: 'f-ideas',
    });
  });

  it('refuses a sibling with the same name, an unknown parent and an unknown section', async () => {
    await expect(service.create(7, 'research', 'ideas')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      service.create(7, 'research', 'Nueva', 'f-otro'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.create(7, 'users', 'Nueva')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('renames and moves a folder but never inside its own subtree', async () => {
    await expect(
      service.update(7, 'research', 'f-promo', {
        name: 'Promos',
        parentId: null,
      }),
    ).resolves.toMatchObject({
      name: 'Promos',
      parentId: null,
    });
    expect(repository.updateFolder).toHaveBeenCalledWith(
      'f-promo',
      'Promos',
      null,
    );
    await expect(
      service.update(7, 'research', 'f-ideas', { parentId: 'f-promo' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deletes a folder handing its subfolders to its parent', async () => {
    await service.remove(7, 'research', 'f-promo');
    expect(repository.deleteFolder).toHaveBeenCalledWith('f-promo', 'f-ideas');
    await expect(
      service.remove(7, 'research', 'f-nadie'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('moves, unfiles and renames an item only when the owner has it', async () => {
    await expect(
      service.updateItem(7, 'videos', 'v-1', {
        folderId: 'f-ideas',
        title: ' Mi video ',
      }),
    ).resolves.toEqual({
      id: 'v-1',
      folderId: 'f-ideas',
    });
    expect(repository.setItemFolder).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ table: 'videos' }),
      'v-1',
      'f-ideas',
    );
    expect(repository.renameItem).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ labelColumn: 'title' }),
      'v-1',
      'Mi video',
    );

    await service.updateItem(7, 'videos', 'v-1', { folderId: null });
    expect(repository.setItemFolder).toHaveBeenLastCalledWith(
      7,
      expect.anything(),
      'v-1',
      null,
    );

    repository.itemExists.mockResolvedValueOnce(false);
    await expect(
      service.updateItem(7, 'videos', 'ajeno', { folderId: null }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('renames without touching the folder column, so it works before the migration', async () => {
    await expect(
      service.updateItem(7, 'presenters', 'p-1', { title: 'Ana' }),
    ).resolves.toEqual({ id: 'p-1' });
    expect(repository.itemFolder).not.toHaveBeenCalled();
    expect(repository.setItemFolder).not.toHaveBeenCalled();
  });
});
