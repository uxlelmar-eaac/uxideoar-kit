import { httpClient } from '@/common/api/HttpClient';

/** The studio sections whose items can be filed in folders (path keys of `/library`). */
export type LibrarySectionKey =
  | 'research'
  | 'scripts'
  | 'audio-tracks'
  | 'storyboards'
  | 'videos'
  | 'brand-kits'
  | 'presenters'
  | 'avatars'
  | 'subtitle-styles';

export interface LibraryFolder {
  id: string;
  name: string;
  parentId: string | null;
  itemCount: number;
}

export interface LibraryFoldersView {
  folders: LibraryFolder[];
  /** Item id → folder id, only for filed items. */
  placements: Record<string, string>;
}

export interface LibraryFolderChanges {
  name?: string;
  parentId?: string | null;
}

export interface LibraryItemChanges {
  /** `null` takes the item out of its folder. */
  folderId?: string | null;
  title?: string;
}

const folders = (section: LibrarySectionKey) => `/library/folders/${section}`;
const item = (section: LibrarySectionKey, id: string) => `/library/items/${section}/${encodeURIComponent(id)}`;

export const listLibraryFolders = (section: LibrarySectionKey): Promise<LibraryFoldersView> =>
  httpClient.get(folders(section));

export const createLibraryFolder = (
  section: LibrarySectionKey,
  input: { name: string; parentId?: string | null },
): Promise<LibraryFolder> => httpClient.post(folders(section), input);

export const updateLibraryFolder = (
  section: LibrarySectionKey,
  folderId: string,
  changes: LibraryFolderChanges,
): Promise<LibraryFolder> => httpClient.patch(`${folders(section)}/${encodeURIComponent(folderId)}`, changes);

export const deleteLibraryFolder = (section: LibrarySectionKey, folderId: string): Promise<void> =>
  httpClient.delete(`${folders(section)}/${encodeURIComponent(folderId)}`);

export const updateLibraryItem = (
  section: LibrarySectionKey,
  id: string,
  changes: LibraryItemChanges,
): Promise<{ id: string; folderId?: string | null }> => httpClient.patch(item(section, id), changes);

export const duplicateLibraryItem = (section: LibrarySectionKey, id: string): Promise<{ id: string }> =>
  httpClient.post(`${item(section, id)}/duplicate`);
