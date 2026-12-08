import { httpClient } from '@/common/api/HttpClient';

export type AvatarShotStatus =
  'queued' | 'generating' | 'review' | 'approved' | 'failed' | 'rejected';

export interface AvatarShotValidation {
  valid?: boolean;
  reasons?: string[];
  model?: string;
  warning?: string | null;
}

export interface AvatarShot {
  id: string;
  group: string;
  slot: string;
  label: string;
  prompt: string;
  note: string | null;
  provider: string | null;
  costUsd: number | null;
  similarity: number | null;
  status: AvatarShotStatus;
  attempts: number;
  failureReason: string | null;
  validation: AvatarShotValidation | null;
  approvedAt: string | null;
  updatedAt: string;
  hasImage: boolean;
}

export interface Avatar {
  id: string;
  name: string;
  kind: string;
  framing: string;
  description: string;
  stylePreset: string | null;
  stylePrompt: string | null;
  hasStyleRef: boolean;
  styleFromBrand: boolean;
  anchorSlot: string;
  anchorShotId: string | null;
  templateId: string;
  sourceCount: number;
  projectId: string | null;
  consentAt: string | null;
  status: 'draft' | 'generating' | 'ready';
  ready: boolean;
  archivedAt: string | null;
  folderId: string | null;
  coverShotId: string | null;
  coverVersion: string | null;
  counts: { total: number; approved: number; review: number; generating: number; failed: number };
  costUsd: number;
  createdAt: string;
  updatedAt: string;
  shots: AvatarShot[];
}

export interface CatalogOption {
  id: string;
  label: string;
}

export interface AvatarCatalog {
  kinds: CatalogOption[];
  framings: CatalogOption[];
  stylePresets: CatalogOption[];
  templates: Array<CatalogOption & { slots: string[] }>;
  shots: Array<{ slot: string; group: string; label: string; extra: boolean }>;
  readySlots: string[];
  anchorSlots: string[];
}

export interface AvatarInput {
  name?: string;
  kind?: string;
  framing?: string;
  description?: string;
  stylePreset?: string | null;
  styleFromBrand?: boolean;
  projectId?: string | null;
  anchorSlot?: string;
  templateId?: string;
  archived?: boolean;
  folderId?: string | null;
}

export interface CostEstimate {
  count: number;
  routeId: string | null;
  perImageUsd: number;
  totalUsd: number;
  routes: Array<{ id: string; costUsd: number }>;
}

const base = (id: string) => `/avatars/${encodeURIComponent(id)}`;

export const listAvatars = (archived = false): Promise<Avatar[]> =>
  httpClient.get(`/avatars${archived ? '?archived=true' : ''}`);
export const getAvatar = (id: string): Promise<Avatar> => httpClient.get(base(id));
export const getAvatarCatalog = (): Promise<AvatarCatalog> => httpClient.get('/avatars/catalog');
export const createAvatar = (input: AvatarInput): Promise<Avatar> =>
  httpClient.post('/avatars', input);
export const updateAvatar = (id: string, input: AvatarInput): Promise<Avatar> =>
  httpClient.patch(base(id), input);
export const duplicateAvatar = (id: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/duplicate`);
export const deleteAvatar = (id: string): Promise<void> => httpClient.delete(base(id));

export const estimateAvatarCost = (id: string, count: number): Promise<CostEstimate> =>
  httpClient.get(`${base(id)}/estimate?count=${count}`);
export const enhanceAvatarDescription = (
  kind: string,
  description: string,
): Promise<{ description: string }> =>
  httpClient.post('/avatars/enhance-description', { kind, description }, { timeoutMs: 90_000 });
export const requestCandidates = (id: string, fromPhotos = false): Promise<Avatar> =>
  httpClient.post(`${base(id)}/candidates`, { fromPhotos });
export const chooseAnchor = (id: string, shotId: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/anchor`, { shotId });
export const planAvatarSet = (
  id: string,
  input: { templateId?: string; add?: string[]; remove?: string[] },
): Promise<Avatar> => httpClient.post(`${base(id)}/set`, input);
export const addAvatarShot = (
  id: string,
  input: { slot?: string; prompt?: string },
): Promise<Avatar> => httpClient.post(`${base(id)}/shots`, input);
export const regenerateShot = (id: string, shotId: string, note?: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/shots/${shotId}/regenerate`, { note });
export const approveShot = (id: string, shotId: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/shots/${shotId}/approve`);
export const rejectShot = (id: string, shotId: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/shots/${shotId}/reject`);
export const cancelAvatarQueue = (id: string): Promise<Avatar> =>
  httpClient.post(`${base(id)}/cancel`);
export const removeAvatarPhoto = (id: string, index: number): Promise<Avatar> =>
  httpClient.delete(`${base(id)}/photos/${index}`);
export const clearStyleReference = (id: string): Promise<Avatar> =>
  httpClient.delete(`${base(id)}/style-reference`);

/** Raw image upload, like library assets: no base64 inflation. */
async function sendImage(path: string, method: 'POST' | 'PUT', file: Blob): Promise<Avatar> {
  const response = await fetch(`/backend${path}`, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': file.type || 'image/png' },
    body: file,
  });
  if (!response.ok) {
    const detail = (await response.json().catch(() => ({}))) as { message?: unknown };
    throw new Error(
      typeof detail.message === 'string'
        ? detail.message
        : `No se pudo subir la imagen (${response.status}).`,
    );
  }
  return (await response.json()) as Avatar;
}

export const uploadAvatarPhoto = (id: string, file: Blob, consent: boolean): Promise<Avatar> =>
  sendImage(`${base(id)}/photos?consent=${consent ? 'true' : 'false'}`, 'POST', file);
export const uploadStyleReference = (id: string, file: Blob): Promise<Avatar> =>
  sendImage(`${base(id)}/style-reference`, 'PUT', file);

/** Transparent PNG of one shot; the version busts the cache after a regeneration. */
export const avatarShotUrl = (id: string, shotId: string, version?: string | null): string =>
  `/backend${base(id)}/shots/${shotId}/image${version ? `?v=${encodeURIComponent(version)}` : ''}`;
export const avatarEventsUrl = (id: string): string => `/backend${base(id)}/events`;
export const estimateNewAvatar = (count: number): Promise<CostEstimate> =>
  httpClient.get(`/avatars/estimate?count=${count}`);
