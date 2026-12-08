import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { LIBRARY_SECTIONS } from '../domain/library-section';
import type { LibraryFolderRepository } from '../infrastructure/library-folder.repository';
import {
  duplicateData,
  LibraryDuplicateService,
} from './library-duplicate.service';

describe('library duplicate', () => {
  it('copies the content, renames it and drops bookkeeping and nulls', () => {
    const data = duplicateData(
      {
        id: 'k-1',
        ownerId: 7,
        name: 'Kit uxcupar',
        isDefault: true,
        primaryColor: '#f28c28',
        logoAssetId: null,
        folderId: 'f-1',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      LIBRARY_SECTIONS['brand-kits'],
    );
    expect(data).toEqual({
      ownerId: 7,
      name: 'Kit uxcupar (copia)',
      isDefault: false,
      primaryColor: '#f28c28',
    });
  });

  it('starts a copied running research idle', () => {
    const data = duplicateData(
      { id: 'r', ownerId: 7, title: 'Tema', status: 'RUNNING', progress: [] },
      LIBRARY_SECTIONS.research,
    );
    expect(data).toEqual({
      ownerId: 7,
      title: 'Tema (copia)',
      status: 'DRAFT',
    });
  });

  it('duplicates a research with its sources into the same folder', async () => {
    const research = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'r-1',
        ownerId: 7,
        title: 'Tema',
        question: '¿Qué?',
      }),
      create: jest.fn().mockResolvedValue({ id: 'r-2' }),
    };
    const researchSource = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 's-1',
          researchId: 'r-1',
          kind: 'URL',
          title: 'Fuente',
          text: 'x',
          meta: null,
        },
      ]),
      create: jest.fn().mockResolvedValue({}),
    };
    const setItemFolder = jest.fn().mockResolvedValue(1);
    const folders = {
      itemFolder: jest.fn().mockResolvedValue('f-1'),
      setItemFolder,
    } as unknown as LibraryFolderRepository;
    const service = new LibraryDuplicateService(
      { research, researchSource } as unknown as PrismaService,
      folders,
    );

    await expect(service.duplicate(7, 'research', 'r-1')).resolves.toEqual({
      id: 'r-2',
    });
    expect(research.findFirst).toHaveBeenCalledWith({
      where: { id: 'r-1', ownerId: 7 },
    });
    expect(researchSource.create).toHaveBeenCalledWith({
      data: { researchId: 'r-2', kind: 'URL', title: 'Fuente', text: 'x' },
    });
    expect(setItemFolder).toHaveBeenCalledWith(
      7,
      LIBRARY_SECTIONS.research,
      'r-2',
      'f-1',
    );
  });

  it('answers 404 for an item of another owner', async () => {
    const script = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
    };
    const service = new LibraryDuplicateService(
      { script } as unknown as PrismaService,
      {} as LibraryFolderRepository,
    );
    await expect(
      service.duplicate(7, 'scripts', 'ajeno'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(script.create).not.toHaveBeenCalled();
  });
});
