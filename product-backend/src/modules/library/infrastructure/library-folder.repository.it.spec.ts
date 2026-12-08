import { PrismaClient } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { LIBRARY_SECTIONS } from '../domain/library-section';
import { LibraryFolderRepository } from './library-folder.repository';

/** Real SQL against a migrated database: set LIBRARY_IT_DATABASE_URL (never the shared one). */
const url = process.env.LIBRARY_IT_DATABASE_URL;
(url ? describe : describe.skip)(
  'LibraryFolderRepository (real database)',
  () => {
    const prisma = new PrismaClient({
      // A skipped describe still runs its body: never construct without a url.
      datasources: {
        db: { url: url ?? 'postgresql://skipped@localhost/none' },
      },
    });
    const repository = new LibraryFolderRepository(
      prisma as unknown as PrismaService,
    );
    const section = LIBRARY_SECTIONS.research;
    let ownerId: number;
    let researchId: string;
    const createdFolders: string[] = [];

    beforeAll(async () => {
      const owner = await prisma.user.findFirstOrThrow({
        select: { id: true },
      });
      ownerId = owner.id;
      researchId = (
        await prisma.research.create({
          data: { ownerId, title: 'IT carpetas', question: '¿?' },
        })
      ).id;
    });

    afterAll(async () => {
      await prisma.research.deleteMany({ where: { id: researchId } });
      await prisma.$executeRawUnsafe(
        'DELETE FROM library_folders WHERE id = ANY($1::text[])',
        createdFolders,
      );
      await prisma.$disconnect();
    });

    it('files an item, counts it, renames it and unfiles it when its folder goes', async () => {
      const parent = await repository.createFolder(
        ownerId,
        section,
        'IT padre',
        null,
      );
      const child = await repository.createFolder(
        ownerId,
        section,
        'IT hija',
        parent.id,
      );
      createdFolders.push(parent.id, child.id);

      expect(
        await repository.setItemFolder(ownerId, section, researchId, parent.id),
      ).toBe(1);
      expect(
        await repository.setItemFolder(
          ownerId + 100_000,
          section,
          researchId,
          null,
        ),
      ).toBe(0);
      expect(
        await repository.renameItem(
          ownerId,
          section,
          researchId,
          'IT renombrada',
        ),
      ).toBe(1);

      const folders = await repository.listFolders(ownerId, section);
      expect(folders.find(folder => folder.id === parent.id)).toMatchObject({
        itemCount: 1,
      });
      expect(await repository.listPlacements(ownerId, section)).toContainEqual({
        id: researchId,
        folderId: parent.id,
      });
      expect(
        (await repository.listFolders(ownerId, LIBRARY_SECTIONS.scripts)).some(
          f => f.id === parent.id,
        ),
      ).toBe(false);

      await repository.deleteFolder(parent.id, null);
      expect(
        await repository.itemFolder(ownerId, section, researchId),
      ).toBeNull();
      const after = await repository.listFolders(ownerId, section);
      expect(after.find(folder => folder.id === child.id)).toMatchObject({
        parentId: null,
      });
      expect(
        (await prisma.research.findUniqueOrThrow({ where: { id: researchId } }))
          .title,
      ).toBe('IT renombrada');
    });
  },
);
