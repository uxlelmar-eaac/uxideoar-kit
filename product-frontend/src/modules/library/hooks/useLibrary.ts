'use client';

import { type QueryKey, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/common/api/ApiError';
import { NotificationContext } from '@/common/notifications/NotificationContext';
import type { NotificationType } from '@/common/notifications/notification.types';
import {
  createLibraryFolder,
  deleteLibraryFolder,
  duplicateLibraryItem,
  type LibraryFolderChanges,
  type LibraryFoldersView,
  type LibraryItemChanges,
  type LibrarySectionKey,
  listLibraryFolders,
  updateLibraryFolder,
  updateLibraryItem,
} from '../api/library.api';
import {
  ALL_PLACE,
  folderTree,
  itemsInPlace,
  type LibraryPlace,
  parsePlace,
  placeCounts,
  serializePlace,
  validPlace,
} from '../lib/libraryPlaces';

export const libraryKeys = {
  folders: (section: LibrarySectionKey) => ['library', section] as const,
};

const EMPTY: LibraryFoldersView = { folders: [], placements: {} };
const placeStorageKey = (section: LibrarySectionKey) => `library-place:${section}`;

function readPlace(section: LibrarySectionKey): LibraryPlace {
  if (typeof window === 'undefined') return ALL_PLACE;
  try {
    return parsePlace(window.sessionStorage.getItem(placeStorageKey(section)));
  } catch {
    return ALL_PLACE;
  }
}

/** True when the backend says the folders migration is not applied yet (503). */
export const isLibraryPending = (error: unknown): boolean => error instanceof ApiError && error.statusCode === 503;

/**
 * Folders, placements and the selected place for one studio section, plus the mutations
 * that file, rename and duplicate its items. `listKey` is the section's own list query,
 * refreshed after a change that alters the items themselves.
 */
export function useLibraryView<T extends { id: string }>(
  section: LibrarySectionKey,
  items: readonly T[],
  listKey: QueryKey,
) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: libraryKeys.folders(section),
    queryFn: () => listLibraryFolders(section),
    retry: false,
    staleTime: 30_000,
  });
  const data = query.data ?? EMPTY;
  const [storedPlace, setStoredPlace] = useState<LibraryPlace>(ALL_PLACE);
  useEffect(() => setStoredPlace(readPlace(section)), [section]);
  const place = validPlace(storedPlace, data.folders);

  const setPlace = useCallback(
    (next: LibraryPlace) => {
      setStoredPlace(next);
      try {
        window.sessionStorage.setItem(placeStorageKey(section), serializePlace(next));
      } catch {
        // Storage is optional: the filter still works for this visit.
      }
    },
    [section],
  );

  const refreshFolders = () => queryClient.invalidateQueries({ queryKey: libraryKeys.folders(section) });
  const refreshAll = () => Promise.all([refreshFolders(), queryClient.invalidateQueries({ queryKey: listKey })]);

  const createFolder = useMutation({
    mutationFn: (input: { name: string; parentId?: string | null }) => createLibraryFolder(section, input),
    onSuccess: refreshFolders,
  });
  const updateFolder = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: LibraryFolderChanges }) =>
      updateLibraryFolder(section, id, changes),
    onSuccess: refreshFolders,
  });
  const removeFolder = useMutation({
    mutationFn: (id: string) => deleteLibraryFolder(section, id),
    onSuccess: refreshFolders,
  });
  const updateItem = useMutation({
    mutationFn: ({ id, changes }: { id: string; changes: LibraryItemChanges }) => updateLibraryItem(section, id, changes),
    onSuccess: refreshAll,
  });
  const duplicateItem = useMutation({
    mutationFn: (id: string) => duplicateLibraryItem(section, id),
    onSuccess: refreshAll,
  });

  const visible = useMemo(
    () => itemsInPlace(items, place, data.folders, data.placements),
    [items, place, data.folders, data.placements],
  );
  const counts = useMemo(() => placeCounts(items, data.folders, data.placements), [items, data.folders, data.placements]);
  const tree = useMemo(() => folderTree(data.folders), [data.folders]);

  return {
    section,
    listKey,
    /** False while the folders migration is pending or the request failed: filing is hidden. */
    available: query.isSuccess,
    pending: isLibraryPending(query.error),
    loading: query.isLoading,
    folders: data.folders,
    tree,
    placements: data.placements,
    counts,
    total: items.length,
    place,
    setPlace,
    visible,
    createFolder,
    updateFolder,
    removeFolder,
    updateItem,
    duplicateItem,
    refreshAll,
  };
}

export type LibraryView = ReturnType<typeof useLibraryView>;

/** `notify` from the app's notification provider; a no-op where there is none (isolated tests, previews). */
export function useLibraryNotify(): (message: string, type: NotificationType) => void {
  const ctx = useContext(NotificationContext);
  return useCallback((message, type) => ctx?.addNotification({ message, type }), [ctx]);
}
