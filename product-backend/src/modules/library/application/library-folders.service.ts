import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  createsFolderCycle,
  normalizeFolderName,
  sameFolderName,
} from '../domain/folder-tree';
import {
  LIBRARY_FOLDER_NAME_MAX,
  LIBRARY_ITEM_LABEL_MAX,
  parseLibrarySection,
  type LibrarySection,
} from '../domain/library-section';
import {
  LibraryFolderRepository,
  type LibraryFolderRow,
} from '../infrastructure/library-folder.repository';

export interface LibraryFoldersView {
  readonly folders: LibraryFolderRow[];
  /** Item id → folder id, for the items that are filed. */
  readonly placements: Record<string, string>;
}

export interface FolderChanges {
  readonly name?: string;
  /** `null` moves the folder to the top level. */
  readonly parentId?: string | null;
}

export interface ItemChanges {
  /** `null` takes the item out of its folder («Sin carpeta»). */
  readonly folderId?: string | null;
  readonly title?: string;
}

/** Folders of one studio section and where each of the owner's items is filed. */
@Injectable()
export class LibraryFoldersService {
  constructor(private readonly repository: LibraryFolderRepository) {}

  async list(ownerId: number, sectionKey: string): Promise<LibraryFoldersView> {
    const section = parseLibrarySection(sectionKey);
    const [folders, placements] = await Promise.all([
      this.repository.listFolders(ownerId, section),
      this.repository.listPlacements(ownerId, section),
    ]);
    return {
      folders,
      placements: Object.fromEntries(
        placements.map(row => [row.id, row.folderId]),
      ),
    };
  }

  async create(
    ownerId: number,
    sectionKey: string,
    rawName: string,
    parentId: string | null = null,
  ): Promise<LibraryFolderRow> {
    const section = parseLibrarySection(sectionKey);
    const folders = await this.repository.listFolders(ownerId, section);
    const name = validName(rawName);
    if (parentId !== null) requireFolder(folders, parentId);
    assertUniqueSibling(folders, name, parentId, null);
    return this.repository.createFolder(ownerId, section, name, parentId);
  }

  async update(
    ownerId: number,
    sectionKey: string,
    folderId: string,
    changes: FolderChanges,
  ): Promise<LibraryFolderRow> {
    const section = parseLibrarySection(sectionKey);
    const folders = await this.repository.listFolders(ownerId, section);
    const folder = requireFolder(folders, folderId);
    const name =
      changes.name === undefined ? folder.name : validName(changes.name);
    const parentId =
      changes.parentId === undefined ? folder.parentId : changes.parentId;
    if (parentId !== null) requireFolder(folders, parentId);
    if (createsFolderCycle(folders, folderId, parentId)) {
      throw new BadRequestException({
        code: 'LIBRARY_FOLDER_CYCLE',
        message: 'Una carpeta no puede ir dentro de sí misma.',
      });
    }
    assertUniqueSibling(folders, name, parentId, folderId);
    await this.repository.updateFolder(folderId, name, parentId);
    return { ...folder, name, parentId };
  }

  async remove(
    ownerId: number,
    sectionKey: string,
    folderId: string,
  ): Promise<void> {
    const section = parseLibrarySection(sectionKey);
    const folder = requireFolder(
      await this.repository.listFolders(ownerId, section),
      folderId,
    );
    await this.repository.deleteFolder(folder.id, folder.parentId);
  }

  async updateItem(
    ownerId: number,
    sectionKey: string,
    itemId: string,
    changes: ItemChanges,
  ): Promise<{ id: string; folderId?: string | null }> {
    const section = parseLibrarySection(sectionKey);
    if (!(await this.repository.itemExists(ownerId, section, itemId)))
      throw itemNotFound(itemId);
    if (changes.title !== undefined)
      await this.rename(ownerId, section, itemId, changes.title);
    if (changes.folderId === undefined) return { id: itemId };
    if (changes.folderId !== null) {
      requireFolder(
        await this.repository.listFolders(ownerId, section),
        changes.folderId,
      );
    }
    await this.repository.setItemFolder(
      ownerId,
      section,
      itemId,
      changes.folderId,
    );
    return { id: itemId, folderId: changes.folderId };
  }

  private async rename(
    ownerId: number,
    section: LibrarySection,
    itemId: string,
    rawTitle: string,
  ): Promise<void> {
    const title = rawTitle.replace(/\s+/g, ' ').trim();
    if (!title || title.length > LIBRARY_ITEM_LABEL_MAX) {
      throw new BadRequestException({
        code: 'LIBRARY_ITEM_TITLE_INVALID',
        message: `El nombre debe tener entre 1 y ${LIBRARY_ITEM_LABEL_MAX} caracteres.`,
      });
    }
    await this.repository.renameItem(ownerId, section, itemId, title);
  }
}

function validName(raw: string): string {
  const name = normalizeFolderName(raw);
  if (!name || name.length > LIBRARY_FOLDER_NAME_MAX) {
    throw new BadRequestException({
      code: 'LIBRARY_FOLDER_NAME_INVALID',
      message: `El nombre de la carpeta debe tener entre 1 y ${LIBRARY_FOLDER_NAME_MAX} caracteres.`,
    });
  }
  return name;
}

function requireFolder(
  folders: readonly LibraryFolderRow[],
  folderId: string,
): LibraryFolderRow {
  const folder = folders.find(candidate => candidate.id === folderId);
  if (!folder)
    throw new NotFoundException({
      code: 'LIBRARY_FOLDER_NOT_FOUND',
      message: 'No existe esa carpeta.',
    });
  return folder;
}

function assertUniqueSibling(
  folders: readonly LibraryFolderRow[],
  name: string,
  parentId: string | null,
  exceptId: string | null,
): void {
  const clash = folders.some(
    folder =>
      folder.id !== exceptId &&
      folder.parentId === parentId &&
      sameFolderName(folder.name, name),
  );
  if (clash) {
    throw new ConflictException({
      code: 'LIBRARY_FOLDER_EXISTS',
      message: `Ya hay una carpeta «${name}» en ese lugar.`,
    });
  }
}

export const itemNotFound = (itemId: string): NotFoundException =>
  new NotFoundException({
    code: 'LIBRARY_ITEM_NOT_FOUND',
    message: `No existe el elemento ${itemId}.`,
  });
