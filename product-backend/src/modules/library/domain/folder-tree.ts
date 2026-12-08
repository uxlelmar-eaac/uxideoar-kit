/** A folder as the tree helpers need it: its id and its parent. */
export interface FolderNode {
  readonly id: string;
  readonly parentId: string | null;
}

/** True when `folderId` would end up inside itself by moving it under `newParentId`. */
export function createsFolderCycle(
  folders: readonly FolderNode[],
  folderId: string,
  newParentId: string | null,
): boolean {
  const parentOf = new Map(folders.map(folder => [folder.id, folder.parentId]));
  let cursor = newParentId;
  const seen = new Set<string>();
  while (cursor !== null && !seen.has(cursor)) {
    if (cursor === folderId) return true;
    seen.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return false;
}

/** Collapses inner whitespace; an empty result means the name is missing. */
export const normalizeFolderName = (name: string): string =>
  name.replace(/\s+/g, ' ').trim();

/** Sibling names compare without case so «Ideas» and «ideas» are the same folder. */
export const sameFolderName = (left: string, right: string): boolean =>
  normalizeFolderName(left).toLocaleLowerCase('es') ===
  normalizeFolderName(right).toLocaleLowerCase('es');
