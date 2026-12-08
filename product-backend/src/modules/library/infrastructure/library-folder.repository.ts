import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { LibrarySection } from '../domain/library-section';

export interface LibraryFolderRow {
  readonly id: string;
  readonly name: string;
  readonly parentId: string | null;
  readonly itemCount: number;
}

export interface LibraryPlacementRow {
  readonly id: string;
  readonly folderId: string;
}

/** Postgres codes for a table or column the pending migration has not created yet. */
const MISSING_RELATION_CODES = new Set(['42P01', '42703']);

/**
 * Folders and item placement in raw SQL, so this module also runs on a Prisma
 * client generated before the `library_folders` migration: until it is
 * applied, every call answers 503 instead of breaking the other modules.
 */
@Injectable()
export class LibraryFolderRepository {
  constructor(private readonly prisma: PrismaService) {}

  listFolders(
    ownerId: number,
    section: LibrarySection,
  ): Promise<LibraryFolderRow[]> {
    return this.run(() =>
      this.prisma.$queryRaw<LibraryFolderRow[]>(Prisma.sql`
        SELECT f.id, f.name, f."parentId",
          (SELECT count(*)::int FROM ${table(section)} t
            WHERE t."folderId" = f.id AND t."ownerId" = f."ownerId") AS "itemCount"
        FROM library_folders f
        WHERE f."ownerId" = ${ownerId} AND f.section = ${section.enumValue}::"LibrarySection"
        ORDER BY lower(f.name)`),
    );
  }

  listPlacements(
    ownerId: number,
    section: LibrarySection,
  ): Promise<LibraryPlacementRow[]> {
    return this.run(() =>
      this.prisma.$queryRaw<LibraryPlacementRow[]>(Prisma.sql`
        SELECT id, "folderId" FROM ${table(section)}
        WHERE "ownerId" = ${ownerId} AND "folderId" IS NOT NULL`),
    );
  }

  async createFolder(
    ownerId: number,
    section: LibrarySection,
    name: string,
    parentId: string | null,
  ): Promise<LibraryFolderRow> {
    const id = randomUUID();
    await this.run(() =>
      this.prisma.$executeRaw(Prisma.sql`
        INSERT INTO library_folders (id, "ownerId", section, name, "parentId", "createdAt", "updatedAt")
        VALUES (${id}, ${ownerId}, ${section.enumValue}::"LibrarySection", ${name}, ${parentId}, now(), now())`),
    );
    return { id, name, parentId, itemCount: 0 };
  }

  updateFolder(
    id: string,
    name: string,
    parentId: string | null,
  ): Promise<number> {
    return this.run(() =>
      this.prisma.$executeRaw(Prisma.sql`
        UPDATE library_folders SET name = ${name}, "parentId" = ${parentId}, "updatedAt" = now()
        WHERE id = ${id}`),
    );
  }

  /** Subfolders move up to the deleted folder's parent; its items go to «Sin carpeta» (FK). */
  async deleteFolder(id: string, parentId: string | null): Promise<void> {
    await this.run(() =>
      this.prisma.$transaction([
        this.prisma.$executeRaw(Prisma.sql`
          UPDATE library_folders SET "parentId" = ${parentId}, "updatedAt" = now() WHERE "parentId" = ${id}`),
        this.prisma.$executeRaw(
          Prisma.sql`DELETE FROM library_folders WHERE id = ${id}`,
        ),
      ]),
    );
  }

  /** The item's folder, `null` when unfiled, `undefined` when the owner has no such item. */
  async itemFolder(
    ownerId: number,
    section: LibrarySection,
    itemId: string,
  ): Promise<string | null | undefined> {
    const rows = await this.run(() =>
      this.prisma.$queryRaw<Array<{ folderId: string | null }>>(Prisma.sql`
        SELECT "folderId" FROM ${table(section)} WHERE id = ${itemId} AND "ownerId" = ${ownerId}`),
    );
    return rows.length === 0 ? undefined : rows[0].folderId;
  }

  /** Reads no library column, so renaming works before the migration too. */
  async itemExists(
    ownerId: number,
    section: LibrarySection,
    itemId: string,
  ): Promise<boolean> {
    const rows = await this.run(() =>
      this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT id FROM ${table(section)} WHERE id = ${itemId} AND "ownerId" = ${ownerId}`),
    );
    return rows.length > 0;
  }

  setItemFolder(
    ownerId: number,
    section: LibrarySection,
    itemId: string,
    folderId: string | null,
  ): Promise<number> {
    return this.run(() =>
      this.prisma.$executeRaw(Prisma.sql`
        UPDATE ${table(section)} SET "folderId" = ${folderId}
        WHERE id = ${itemId} AND "ownerId" = ${ownerId}`),
    );
  }

  renameItem(
    ownerId: number,
    section: LibrarySection,
    itemId: string,
    label: string,
  ): Promise<number> {
    return this.run(() =>
      this.prisma.$executeRaw(Prisma.sql`
        UPDATE ${table(section)} SET ${Prisma.raw(`"${section.labelColumn}"`)} = ${label}, "updatedAt" = now()
        WHERE id = ${itemId} AND "ownerId" = ${ownerId}`),
    );
  }

  private async run<T>(query: () => Promise<T>): Promise<T> {
    try {
      return await query();
    } catch (error) {
      if (isMissingRelation(error)) {
        throw new ServiceUnavailableException({
          code: 'LIBRARY_MIGRATION_PENDING',
          message:
            'Las carpetas de la biblioteca necesitan aplicar la migración library_folders.',
        });
      }
      throw error;
    }
  }
}

const table = (section: LibrarySection): Prisma.Sql =>
  Prisma.raw(`"${section.table}"`);

export function isMissingRelation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  const code = (error.meta as { code?: string } | undefined)?.code;
  return (
    (code !== undefined && MISSING_RELATION_CODES.has(code)) ||
    /does not exist/.test(error.message)
  );
}
