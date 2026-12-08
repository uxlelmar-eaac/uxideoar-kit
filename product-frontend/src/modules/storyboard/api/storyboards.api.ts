import { httpClient } from '@/common/api/HttpClient';
import type {
  IllustrateMode,
  SceneImagesNotice,
  SceneImagesResult,
} from '@/modules/studio/api/studio-projects.api';
import {
  sceneFromStored,
  sceneToStored,
  storedSceneOf,
  type StoredScene,
  type StudioScene,
} from '@/modules/studio/lib/studioScene';
import type { VisualStyleId } from '@/modules/studio/lib/visualStyles';

export type StoryboardVersionOrigin = 'manual' | 'illustrate' | 'sync' | 'restore';

export interface StoryboardSummary {
  id: string;
  title: string;
  formatId: string;
  visualStyleId: string | null;
  lookId: string | null;
  sceneCount: number;
  illustratedCount: number;
  coverUrl: string | null;
  script: { id: string; title: string } | null;
  audioTrack: { id: string; title: string } | null;
  projectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoryboardDetail extends StoryboardSummary {
  scenes: StudioScene[];
  narration: { url: string; durationMs: number | null } | null;
  projects: Array<{ id: string; title: string }>;
}

export interface StoryboardPatch {
  title?: string;
  formatId?: string;
  visualStyleId?: string | null;
  lookId?: string | null;
  audioTrackId?: string | null;
  scenes?: readonly StudioScene[];
}

export interface StoryboardVersion {
  id: string;
  label: string;
  origin: StoryboardVersionOrigin;
  sceneCount: number;
  illustratedCount: number;
  createdAt: string;
}

export interface IllustrateStoryboardResult {
  storyboard: StoryboardDetail;
  notice: SceneImagesNotice | null;
  generatedCount: number;
}

/** Same cap as the server: the newest stills of each scene. */
const MAX_HISTORY = 40;
/** Image APIs answer in 10-30 s each and the server paints three scenes at a time. */
const ILLUSTRATE_TIMEOUT_MS = 300_000;
const SCENE_IMAGES_TIMEOUT_MS = 180_000;

const base = (id: string) => `/storyboards/${encodeURIComponent(id)}`;

type RawDetail = Omit<StoryboardDetail, 'scenes'> & { scenes: unknown[] };

/** Scenes arrive with ids; anything unreadable is dropped. */
const toDetail = (raw: RawDetail): StoryboardDetail => ({
  ...raw,
  scenes: raw.scenes
    .map(storedSceneOf)
    .filter((scene): scene is StoredScene => scene !== null)
    .map(sceneFromStored),
});

/** Empty scenes are kept: the workshop is where they get their text. */
const toWire = (scenes: readonly StudioScene[]) =>
  scenes.map(scene => {
    const stored = sceneToStored(scene);
    return stored.history ? { ...stored, history: stored.history.slice(-MAX_HISTORY) } : stored;
  });

export const listStoryboards = (): Promise<StoryboardSummary[]> => httpClient.get('/storyboards');

export const createStoryboard = async (input: {
  title?: string;
  scriptId?: string;
  audioTrackId?: string;
  projectId?: string;
}): Promise<StoryboardDetail> => toDetail(await httpClient.post<RawDetail>('/storyboards', input));

export const getStoryboard = async (id: string): Promise<StoryboardDetail> =>
  toDetail(await httpClient.get<RawDetail>(base(id)));

export const updateStoryboard = async (id: string, patch: StoryboardPatch): Promise<StoryboardDetail> =>
  toDetail(
    await httpClient.patch<RawDetail>(base(id), {
      ...patch,
      ...(patch.scenes ? { scenes: toWire(patch.scenes) } : {}),
    }),
  );

export const deleteStoryboard = (id: string): Promise<void> => httpClient.delete(base(id));

export const syncStoryboardScript = async (id: string): Promise<StoryboardDetail> =>
  toDetail(await httpClient.post<RawDetail>(`${base(id)}/sync-script`));

export const linkStoryboardToProject = async (id: string, projectId: string): Promise<StoryboardDetail> =>
  toDetail(await httpClient.post<RawDetail>(`${base(id)}/link`, { projectId }));

/** A new project takes these scenes, the script and the track; the answer is the new video. */
export const createVideoFromStoryboard = (id: string): Promise<{ id: string }> =>
  httpClient.post(`${base(id)}/video`);

export const illustrateStoryboard = async (id: string, mode: IllustrateMode): Promise<IllustrateStoryboardResult> => {
  const result = await httpClient.post<Omit<IllustrateStoryboardResult, 'storyboard'> & { storyboard: RawDetail }>(
    `${base(id)}/illustrate`,
    { mode },
    { timeoutMs: ILLUSTRATE_TIMEOUT_MS },
  );
  return { ...result, storyboard: toDetail(result.storyboard) };
};

export const generateStoryboardSceneImages = (
  id: string,
  input: { text: string; imagePrompt?: string; visualStyleId?: VisualStyleId; count?: number },
): Promise<SceneImagesResult> =>
  httpClient.post(`${base(id)}/scene-images`, input, { timeoutMs: SCENE_IMAGES_TIMEOUT_MS });

export const listStoryboardVersions = (id: string): Promise<StoryboardVersion[]> =>
  httpClient.get(`${base(id)}/versions`);

export const saveStoryboardVersion = (id: string, label?: string): Promise<StoryboardVersion[]> =>
  httpClient.post(`${base(id)}/versions`, { label });

export const restoreStoryboardVersion = async (id: string, versionId: string): Promise<StoryboardDetail> =>
  toDetail(await httpClient.post<RawDetail>(`${base(id)}/versions/${encodeURIComponent(versionId)}/restore`));
