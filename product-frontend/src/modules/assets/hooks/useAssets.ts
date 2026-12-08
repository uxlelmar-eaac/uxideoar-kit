'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  bulkAssets,
  createAssetFolder,
  deleteAsset,
  deleteAssetFolder,
  generateImage,
  listAssetFolders,
  listAssets,
  renameAssetFolder,
  updateAsset,
  uploadAsset,
  type Asset,
  type AssetFolder,
  type AssetPatch,
  type BulkAssetRequest,
  type GenerateImageInput,
  type LibraryAsset,
} from '../api/assets.api';

const assetKeys = {
  list: ['assets', 'list'] as const,
  folders: ['assets', 'folders'] as const,
};

export function useAssetsQuery() {
  return useQuery<LibraryAsset[]>({
    queryKey: assetKeys.list,
    queryFn: listAssets,
    staleTime: 30_000,
  });
}

export function useAssetFoldersQuery() {
  return useQuery<AssetFolder[]>({
    queryKey: assetKeys.folders,
    queryFn: listAssetFolders,
    staleTime: 30_000,
  });
}

/** Files and folder counts change together: moving a file changes both. */
const useRefreshLibrary = () => {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: assetKeys.list }),
      queryClient.invalidateQueries({ queryKey: assetKeys.folders }),
    ]);
};

export function useUploadAssetMutation() {
  const refresh = useRefreshLibrary();
  return useMutation<Asset, Error, File>({
    mutationFn: uploadAsset,
    onSuccess: () => refresh(),
  });
}

export function useDeleteAssetMutation() {
  const refresh = useRefreshLibrary();
  return useMutation<void, Error, number>({
    mutationFn: deleteAsset,
    onSuccess: () => refresh(),
  });
}

export function useUpdateAssetMutation() {
  const refresh = useRefreshLibrary();
  return useMutation<Asset, Error, { id: number; patch: AssetPatch }>({
    mutationFn: ({ id, patch }) => updateAsset(id, patch),
    onSuccess: () => refresh(),
  });
}

export function useBulkAssetsMutation() {
  const refresh = useRefreshLibrary();
  return useMutation<{ affected: number }, Error, BulkAssetRequest>({
    mutationFn: bulkAssets,
    onSuccess: () => refresh(),
  });
}

export function useAssetFolderMutations() {
  const refresh = useRefreshLibrary();
  const create = useMutation<AssetFolder, Error, string>({
    mutationFn: createAssetFolder,
    onSuccess: () => refresh(),
  });
  const rename = useMutation<AssetFolder, Error, { id: string; name: string }>({
    mutationFn: ({ id, name }) => renameAssetFolder(id, name),
    onSuccess: () => refresh(),
  });
  const remove = useMutation<void, Error, string>({
    mutationFn: deleteAssetFolder,
    onSuccess: () => refresh(),
  });
  return { create, rename, remove };
}

export function useGenerateImageMutation() {
  const queryClient = useQueryClient();
  return useMutation<Asset, Error, GenerateImageInput>({
    mutationFn: generateImage,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: assetKeys.list }),
  });
}
