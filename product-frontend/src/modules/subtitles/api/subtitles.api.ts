import { httpClient } from '@/common/api/HttpClient';
import type { SubtitleCue, SubtitleRange, SubtitleStyle } from '@/shared/subtitle-style';

/** One style of the gallery (system or the user's own). */
export interface SubtitleStyleView {
  id: string;
  name: string;
  style: SubtitleStyle;
  /** `system`: shared and read-only; editing it makes a personal copy. */
  kind: 'system' | 'custom';
  systemKey: string | null;
  /** Personal copy of this system style («Restablecer» goes back to it). */
  baseSystemKey: string | null;
  folderId: string | null;
  archived: boolean;
  usage: number;
  updatedAt: string;
}

export interface SubtitleStyleChanges {
  name?: string;
  style?: SubtitleStyle;
  archived?: boolean;
}

export interface CatalogFontView {
  id: string;
  label: string;
  category: string;
  license: string;
  faces: { family: string; weight: number; italic: boolean; url: string }[];
}

export interface UserFontView {
  id: string;
  family: string;
  weight: number;
  italic: boolean;
  sizeBytes: number;
  url: string;
  createdAt?: string;
}

export interface SubtitleFontsView {
  catalog: CatalogFontView[];
  user: UserFontView[];
}

export interface VideoSubtitleRender {
  id: string;
  templateId: string | null;
  cutId: string | null;
  createdAt: string;
  /** True when the clean base exists: reapplying only burns the subtitles. */
  hasBase: boolean;
}

export interface VideoSubtitlesView {
  videoId: string;
  title: string;
  migrationPending: boolean;
  styleId: string | null;
  ranges: SubtitleRange[];
  /** Burn switch of the video; null follows the style. */
  burn: boolean | null;
  effectiveStyle: SubtitleStyle;
  renders: VideoSubtitleRender[];
  reapplying: boolean;
}

export interface VideoSubtitlesChanges {
  styleId?: string | null;
  ranges?: SubtitleRange[];
  burn?: boolean | null;
}

export interface SubtitleVideoRow {
  id: string;
  title: string;
  updatedAt: string;
  formats: string[];
  reapplying: boolean;
}

/** Cue index → indexes of its key words. */
export type EmphasisMarks = Record<string, number[]>;

export interface EmphasisState {
  renderJobId: string;
  marks: EmphasisMarks;
  aiAvailable: boolean;
  aiReason: string | null;
  cached?: boolean;
}

const STYLES = '/subtitle-styles';

export const listSubtitleStyles = (archived = false): Promise<SubtitleStyleView[]> =>
  httpClient.get(`${STYLES}${archived ? '?archived=true' : ''}`);
export const getSubtitleStyle = (id: string): Promise<SubtitleStyleView> =>
  httpClient.get(`${STYLES}/${id}`);
export const createSubtitleStyle = (input: SubtitleStyleChanges): Promise<SubtitleStyleView> =>
  httpClient.post(STYLES, input);
/** On a system style the backend answers with the user's personal copy. */
export const updateSubtitleStyle = (
  id: string,
  changes: SubtitleStyleChanges,
): Promise<SubtitleStyleView> => httpClient.patch(`${STYLES}/${id}`, changes);
export const duplicateSubtitleStyle = (id: string): Promise<SubtitleStyleView> =>
  httpClient.post(`${STYLES}/${id}/duplicate`);
export const resetSubtitleStyle = (id: string): Promise<SubtitleStyleView> =>
  httpClient.post(`${STYLES}/${id}/reset`);
export const deleteSubtitleStyle = (id: string): Promise<void> =>
  httpClient.delete(`${STYLES}/${id}`);
export const subtitleStyleUsage = (
  id: string,
): Promise<{ count: number; videos: { id: string; title: string }[] }> =>
  httpClient.get(`${STYLES}/${id}/usage`);
export const reapplySubtitleStyle = (id: string): Promise<{ queued: number }> =>
  httpClient.post(`${STYLES}/${id}/reapply`);
export const getKitSubtitleStyle = (
  kitId: string,
): Promise<{ kitId: string; styleId: string | null }> => httpClient.get(`${STYLES}/kits/${kitId}`);
export const setKitSubtitleStyle = (
  kitId: string,
  styleId: string | null,
): Promise<{ kitId: string; styleId: string | null }> =>
  httpClient.put(`${STYLES}/kits/${kitId}`, { styleId });

export const listSubtitleFonts = (): Promise<SubtitleFontsView> =>
  httpClient.get('/subtitle-fonts');
export const deleteSubtitleFont = (id: string): Promise<void> =>
  httpClient.delete(`/subtitle-fonts/${id}`);

/** Sends the raw file; the backend checks it opens and has Spanish letters. */
export async function uploadSubtitleFont(file: File, rightsAck: boolean): Promise<UserFontView> {
  const type = file.name.toLowerCase().endsWith('.otf') ? 'font/otf' : 'font/ttf';
  const response = await fetch(`/backend/subtitle-fonts?rightsAck=${rightsAck}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': type },
    body: file,
  });
  const body = (await response.json().catch(() => null)) as
    { message?: string | string[] } | UserFontView | null;
  if (!response.ok) {
    const message = body && 'message' in body ? body.message : null;
    throw new Error(
      Array.isArray(message)
        ? message.join(' ')
        : (message ?? `No se pudo subir la fuente (${response.status}).`),
    );
  }
  return body as UserFontView;
}

/** Bytes of a font for the browser preview (user fonts need the session). */
export async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(`/backend${url}`, { credentials: 'include' });
  if (!response.ok) throw new Error(`Fuente no disponible (${response.status}).`);
  return new Uint8Array(await response.arrayBuffer());
}

export const listSubtitleVideos = (): Promise<SubtitleVideoRow[]> =>
  httpClient.get('/subtitle-videos');
export const getVideoSubtitles = (videoId: string): Promise<VideoSubtitlesView> =>
  httpClient.get(`/videos/${videoId}/subtitles`);
export const putVideoSubtitles = (
  videoId: string,
  changes: VideoSubtitlesChanges,
): Promise<VideoSubtitlesView> => httpClient.put(`/videos/${videoId}/subtitles`, changes);
export const reapplyVideoSubtitles = (videoId: string): Promise<{ queued: number }> =>
  httpClient.post(`/videos/${videoId}/subtitles/reapply`);
export const getEmphasis = (videoId: string, renderJobId: string): Promise<EmphasisState> =>
  httpClient.get(`/videos/${videoId}/subtitles/emphasis/${renderJobId}`);
/** Without `marks` the connected text AI picks the key words. */
export const markEmphasis = (
  videoId: string,
  renderJobId: string,
  marks?: EmphasisMarks,
): Promise<EmphasisState> =>
  httpClient.post(
    `/videos/${videoId}/subtitles/emphasis`,
    { renderJobId, marks },
    { timeoutMs: 120_000 },
  );

/** The cues a render burns: its .srt with the narration's word timings. */
export const getRenderSubtitleCues = (renderJobId: string): Promise<SubtitleCue[]> =>
  httpClient.get(`/render-jobs/${renderJobId}/subtitle-cues`);
