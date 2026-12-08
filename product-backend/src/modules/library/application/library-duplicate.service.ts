import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  LIBRARY_ITEM_LABEL_MAX,
  parseLibrarySection,
  type LibrarySection,
} from '../domain/library-section';
import { LibraryFolderRepository } from '../infrastructure/library-folder.repository';
import { itemNotFound } from './library-folders.service';

type Row = Record<string, unknown>;

/** The two calls a duplicate needs from any section's Prisma delegate. */
interface CopyableDelegate {
  findFirst(args: {
    where: { id: string; ownerId: number };
  }): Promise<Row | null>;
  create(args: { data: Row }): Promise<{ id: string }>;
}

/** Bookkeeping the copy gets fresh, and the folder the repository sets afterwards. */
const NOT_COPIED = new Set([
  'id',
  'createdAt',
  'updatedAt',
  'folderId',
  'progress',
  'lastError',
]);
const COPY_SUFFIX = ' (copia)';

/** Copies the row's own content: a duplicate starts idle and is never the default kit. */
export function duplicateData(row: Row, section: LibrarySection): Row {
  const data: Row = {};
  for (const [key, value] of Object.entries(row)) {
    // Prisma refuses a bare `null` for Json columns; leaving it out keeps the default.
    if (NOT_COPIED.has(key) || value === null) continue;
    data[key] = value;
  }
  const rawLabel = row[section.labelColumn];
  const label = typeof rawLabel === 'string' ? rawLabel : '';
  data[section.labelColumn] =
    `${label.slice(0, LIBRARY_ITEM_LABEL_MAX - COPY_SUFFIX.length)}${COPY_SUFFIX}`;
  if (data.status === 'RUNNING') data.status = 'DRAFT';
  if (section.delegate === 'brandKit') data.isDefault = false;
  // A copy of an edited system style is a plain style of its own.
  if (section.delegate === 'subtitleStyle') {
    delete data.systemKey;
    delete data.baseSystemKey;
    delete data.archivedAt;
  }
  return data;
}

/** «Duplicar» for every studio section, filing the copy next to the original. */
@Injectable()
export class LibraryDuplicateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly folders: LibraryFolderRepository,
  ) {}

  async duplicate(
    ownerId: number,
    sectionKey: string,
    itemId: string,
  ): Promise<{ id: string }> {
    const section = parseLibrarySection(sectionKey);
    // An avatar copy also copies its shots on disk: `POST /avatars/:id/duplicate`.
    if (section.delegate === 'avatar')
      throw new BadRequestException('Duplica el avatar desde Avatares.');
    const delegate = this.prisma[
      section.delegate
    ] as unknown as CopyableDelegate;
    const row = await delegate.findFirst({ where: { id: itemId, ownerId } });
    if (!row) throw itemNotFound(itemId);
    const copy = await delegate.create({ data: duplicateData(row, section) });
    if (section.delegate === 'research')
      await this.copySources(itemId, copy.id);
    const folderId = await this.folders
      .itemFolder(ownerId, section, itemId)
      .catch(() => null);
    if (folderId)
      await this.folders.setItemFolder(ownerId, section, copy.id, folderId);
    return { id: copy.id };
  }

  private async copySources(
    fromResearchId: string,
    toResearchId: string,
  ): Promise<void> {
    const sources = await this.prisma.researchSource.findMany({
      where: { researchId: fromResearchId },
    });
    for (const source of sources) {
      const data: Row = { researchId: toResearchId };
      for (const [key, value] of Object.entries(source)) {
        if (
          key === 'id' ||
          key === 'researchId' ||
          key === 'createdAt' ||
          key === 'updatedAt' ||
          value === null
        )
          continue;
        data[key] = value;
      }
      await this.prisma.researchSource.create({ data: data as never });
    }
  }
}
