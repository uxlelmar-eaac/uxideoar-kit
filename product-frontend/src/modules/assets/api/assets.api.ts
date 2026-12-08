import { httpClient } from '@/common/api/HttpClient';

export type AssetOrigin = 'upload' | 'ai_image' | 'ai_clip' | 'anim_clip' | 'voice' | 'music' | 'sfx' | 'mix';

/** One file in the user's library. `url` is same-origin and needs the cookie. */
export interface Asset {
  id: number;
  /** `IMAGE`, `AUDIO` o `VIDEO`: lo decide el servidor por la firma del archivo. */
  kind: string;
  /** File name as stored. */
  name: string;
  /** What to show: the user's name, else a short automatic one. Older servers omit it. */
  title?: string;
  customTitle?: boolean;
  origin?: AssetOrigin | string;
  favorite?: boolean;
  tags?: string[];
  folderId?: string | null;
  mimeType: string;
  byteSize: number;
  createdAt: string;
  url: string;
}

export type AssetUsageKind = 'storyboard' | 'audio' | 'video' | 'brand';

export interface AssetUsage {
  kind: AssetUsageKind;
  id: string;
  title: string;
  detail: string;
  variant?: boolean;
  projectId: string | null;
  projectTitle: string | null;
}

/** A file as the library page lists it: where it is used, automatic tags and repeats. */
export interface LibraryAsset extends Asset {
  title: string;
  customTitle: boolean;
  origin: AssetOrigin | string;
  favorite: boolean;
  tags: string[];
  folderId: string | null;
  prompt: string | null;
  autoTags: string[];
  usage: AssetUsage[];
  duplicateOf: number | null;
}

export interface AssetFolder {
  id: string;
  name: string;
  count: number;
  createdAt: string;
}

export interface AssetPatch {
  title?: string | null;
  favorite?: boolean;
  tags?: string[];
  folderId?: string | null;
}

export type BulkAssetAction = 'move' | 'favorite' | 'unfavorite' | 'tag' | 'untag' | 'delete';

export interface BulkAssetRequest {
  ids: number[];
  action: BulkAssetAction;
  folderId?: string | null;
  tags?: string[];
}

export const listAssets = (): Promise<LibraryAsset[]> => httpClient.get<LibraryAsset[]>('/assets');

export const updateAsset = (id: number, patch: AssetPatch): Promise<Asset> =>
  httpClient.patch<Asset>(`/assets/${id}`, patch);

export const bulkAssets = (request: BulkAssetRequest): Promise<{ affected: number }> =>
  httpClient.post<{ affected: number }>('/assets/bulk', request);

export const listAssetFolders = (): Promise<AssetFolder[]> => httpClient.get<AssetFolder[]>('/assets/folders');

export const createAssetFolder = (name: string): Promise<AssetFolder> =>
  httpClient.post<AssetFolder>('/assets/folders', { name });

export const renameAssetFolder = (id: string, name: string): Promise<AssetFolder> =>
  httpClient.patch<AssetFolder>(`/assets/folders/${id}`, { name });

export const deleteAssetFolder = (id: string): Promise<void> => httpClient.delete<void>(`/assets/folders/${id}`);

export interface GenerateImageInput {
  prompt: string;
  /** Visual style of the video; the server appends it so the still matches the other scenes. */
  visualStyleId?: string;
}

/** One still from the user's own key. The server stores it and returns the row. */
export const generateImage = (input: GenerateImageInput): Promise<Asset> =>
  httpClient.post<Asset>('/ai/images', input);

export const deleteAsset = (id: number): Promise<void> => httpClient.delete<void>(`/assets/${id}`);

/**
 * Uploads the raw bytes: the backend parses image, audio and clip bodies on this route, so a
 * 5 MB photo is not encoded into an 8 MB JSON string.
 */
export const uploadAsset = async (file: File): Promise<Asset> => {
  const response = await fetch('/backend/assets', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': file.type,
      'X-Asset-Name': file.name,
    },
    body: file,
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(
      typeof detail === 'object' && detail !== null && 'message' in detail
        ? String((detail as { message: unknown }).message)
        : `No se pudo subir el archivo (${response.status}).`,
    );
  }
  return (await response.json()) as Asset;
};
