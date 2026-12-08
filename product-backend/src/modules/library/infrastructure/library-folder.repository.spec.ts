import { ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { LIBRARY_SECTIONS } from '../domain/library-section';
import {
  isMissingRelation,
  LibraryFolderRepository,
} from './library-folder.repository';

const missingTable = new Prisma.PrismaClientKnownRequestError(
  'relation "library_folders" does not exist',
  {
    code: 'P2010',
    clientVersion: 'test',
    meta: { code: '42P01' },
  },
);

describe('LibraryFolderRepository before the migration', () => {
  it('answers 503 with a clear code instead of a raw database error', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(missingTable),
    } as unknown as PrismaService;
    const repository = new LibraryFolderRepository(prisma);
    await expect(
      repository.listFolders(7, LIBRARY_SECTIONS.research),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('lets any other error through', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('boom')),
    } as unknown as PrismaService;
    await expect(
      new LibraryFolderRepository(prisma).listPlacements(
        7,
        LIBRARY_SECTIONS.videos,
      ),
    ).rejects.toThrow('boom');
    expect(isMissingRelation(new Error('x'))).toBe(false);
  });
});
