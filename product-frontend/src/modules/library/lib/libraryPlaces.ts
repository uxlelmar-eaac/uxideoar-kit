import type { LibraryFolder } from '../api/library.api';

/** Where the list is looking: everything, the items without a folder, or one folder (and its subfolders). */
export type LibraryPlace = { kind: 'all' } | { kind: 'unfiled' } | { kind: 'folder'; id: string };

export const ALL_PLACE: LibraryPlace = { kind: 'all' };

export interface FolderNode {
  folder: LibraryFolder;
  depth: number;
}

const byName = (a: LibraryFolder, b: LibraryFolder) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' });

/** Folders in display order: each parent followed by its children, alphabetical, with their depth. */
export function folderTree(folders: readonly LibraryFolder[]): FolderNode[] {
  const known = new Set(folders.map((folder) => folder.id));
  const children = new Map<string | null, LibraryFolder[]>();
  for (const folder of folders) {
    const parent = folder.parentId && known.has(folder.parentId) ? folder.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), folder]);
  }
  const out: FolderNode[] = [];
  const seen = new Set<string>();
  const walk = (parent: string | null, depth: number) => {
    for (const folder of [...(children.get(parent) ?? [])].sort(byName)) {
      if (seen.has(folder.id)) continue;
      seen.add(folder.id);
      out.push({ folder, depth });
      walk(folder.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

/** The folder and every folder below it. */
export function descendantIds(folders: readonly LibraryFolder[], rootId: string): Set<string> {
  const ids = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const folder of folders) {
      if (folder.parentId && ids.has(folder.parentId) && !ids.has(folder.id)) {
        ids.add(folder.id);
        grew = true;
      }
    }
  }
  return ids;
}

/** Items visible in a place; a folder shows its subfolders' items too. */
export function itemsInPlace<T extends { id: string }>(
  items: readonly T[],
  place: LibraryPlace,
  folders: readonly LibraryFolder[],
  placements: Readonly<Record<string, string>>,
): T[] {
  if (place.kind === 'all') return [...items];
  if (place.kind === 'unfiled') return items.filter((item) => !placements[item.id]);
  const ids = descendantIds(folders, place.id);
  return items.filter((item) => {
    const folderId = placements[item.id];
    return folderId !== undefined && ids.has(folderId);
  });
}

/** Items per folder including subfolders, plus the unfiled count, computed from the loaded items. */
export function placeCounts<T extends { id: string }>(
  items: readonly T[],
  folders: readonly LibraryFolder[],
  placements: Readonly<Record<string, string>>,
): { unfiled: number; byFolder: Record<string, number> } {
  const byFolder: Record<string, number> = {};
  for (const folder of folders) byFolder[folder.id] = itemsInPlace(items, { kind: 'folder', id: folder.id }, folders, placements).length;
  return { unfiled: itemsInPlace(items, { kind: 'unfiled' }, folders, placements).length, byFolder };
}

/** Keeps a stored place only while it still exists. */
export function validPlace(place: LibraryPlace, folders: readonly LibraryFolder[]): LibraryPlace {
  if (place.kind !== 'folder') return place;
  return folders.some((folder) => folder.id === place.id) ? place : ALL_PLACE;
}

export function parsePlace(raw: string | null): LibraryPlace {
  if (raw === 'unfiled') return { kind: 'unfiled' };
  if (raw?.startsWith('folder:')) return { kind: 'folder', id: raw.slice('folder:'.length) };
  return ALL_PLACE;
}

export const serializePlace = (place: LibraryPlace): string =>
  place.kind === 'folder' ? `folder:${place.id}` : place.kind;

export const samePlace = (a: LibraryPlace, b: LibraryPlace): boolean => serializePlace(a) === serializePlace(b);
