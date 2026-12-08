import { httpClient } from '@/common/api/HttpClient';
import type { StagesProgress, StyleCard } from './styles.api';
import type { VisualStyleId } from '../lib/visualStyles';
import type { StoredScene } from '../lib/studioScene';
import type { Asset } from '@/modules/assets/api/assets.api';
import type { SceneKind } from '../lib/sceneKind';

export interface StudioProject {
  id: string;
  styleId: string;
  title: string;
  slug: string;
  formatId: string;
  status: string;
  brief: string | null;
  /** Research workshop entry the video uses, if any. */
  researchId: string | null;
  /** Script workshop entry that narrates the video, if any. */
  scriptId?: string | null;
  /** Audio workshop track that voices the video, if any. */
  audioTrackId?: string | null;
  /** Storyboard whose scenes this project's `scenes.json` follows. */
  storyboardId?: string | null;
  workspacePath: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudioProjectDetail {
  project: StudioProject;
  card: StyleCard;
  progress: StagesProgress;
  sessionId: string | null;
}

export interface AgentMessage {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

export const createStudioProject = (input: {
  styleId: string;
  title: string;
  formatId?: string;
  brief?: string;
}): Promise<StudioProject> =>
  httpClient.post<StudioProject>('/studio/projects', input);

/** One project + agent kick per URL (requires ≥2 links). */
export const batchStudioProjectsFromUrls = (input: {
  styleId: string;
  content: string;
  formatId?: string;
}): Promise<{
  projects: Array<{ projectId: string; url: string; toolsRun: string[] }>;
}> => httpClient.post('/studio/projects/batch-urls', input);

export const listStudioProjects = (): Promise<StudioProject[]> =>
  httpClient.get<StudioProject[]>('/studio/projects');

/** Only the archived projects, for the «Archivados» view of Inicio. */
export const listArchivedStudioProjects = (): Promise<StudioProject[]> =>
  httpClient.get<StudioProject[]>('/studio/projects?archived=true');

/** Renames a project, or archives (ARCHIVED) / restores (ACTIVE) it. */
export const updateStudioProject = (
  id: string,
  changes: { title?: string; status?: 'ACTIVE' | 'ARCHIVED' },
): Promise<StudioProject> =>
  httpClient.patch<StudioProject>(`/studio/projects/${encodeURIComponent(id)}`, changes);

/** Deletes a project; the research, script, track, scenes and videos it used stay in their libraries. */
export const deleteStudioProject = (id: string): Promise<{ id: string }> =>
  httpClient.delete<{ id: string }>(`/studio/projects/${encodeURIComponent(id)}`);

export const getStudioProject = (id: string): Promise<StudioProjectDetail> =>
  httpClient.get<StudioProjectDetail>(`/studio/projects/${id}`);

export const getProjectStages = (id: string): Promise<StagesProgress> =>
  httpClient.get<StagesProgress>(`/studio/projects/${id}/stages`);

export const upsertProjectArtifact = (
  id: string,
  input: {
    readyKey: string;
    kind: string;
    textContent?: string;
    assetId?: number;
    renderJobId?: string;
  },
): Promise<unknown> =>
  httpClient.post(`/studio/projects/${id}/artifacts`, input);

export const listProjectMessages = (id: string): Promise<AgentMessage[]> =>
  httpClient.get<AgentMessage[]>(`/studio/projects/${id}/messages`);

export const chatStudioProject = (
  id: string,
  content: string,
): Promise<{
  reply: string;
  messages: AgentMessage[];
  toolsRun: string[];
}> => httpClient.post(`/studio/projects/${id}/chat`, { content });

export const researchStudioProject = (
  id: string,
  content: string,
): Promise<{
  readyKey: string;
  markdown: string;
  urls: string[];
}> => httpClient.post(`/studio/projects/${id}/research`, { content });

export const getProjectArtifact = (
  id: string,
  readyKey: string,
): Promise<{ readyKey: string; textContent: string }> =>
  httpClient.get(
    `/studio/projects/${id}/artifacts/${encodeURIComponent(readyKey)}`,
  );

/**
 * Same as getProjectArtifact but returns null when the readyKey is missing.
 * Asks with `optional=1` so a stage not written yet is not a 404 in the console.
 */
export const getProjectArtifactOrNull = async (
  id: string,
  readyKey: string,
): Promise<{ readyKey: string; textContent: string } | null> => {
  try {
    const row = await httpClient.get<{
      readyKey: string;
      textContent: string | null;
    }>(
      `/studio/projects/${id}/artifacts/${encodeURIComponent(readyKey)}?optional=1`,
    );
    return row?.textContent == null ? null : { ...row, textContent: row.textContent };
  } catch {
    return null;
  }
};

/** Why some scenes kept the style background after the storyboard. */
export type SceneImagesNotice = 'no_image_provider' | 'some_images_failed';

export interface ProjectStoryboard {
  scenes: StoredScene[];
  notice: SceneImagesNotice | null;
  generatedCount: number;
}

/** `missing` paints scenes without a still; `all` repaints every scene. */
export type IllustrateMode = 'missing' | 'all';

/** Image APIs answer in 10-30 s each and the server paints three scenes at a time. */
const STORYBOARD_TIMEOUT_MS = 300_000;

/** `POST /studio/projects/:id/storyboard`: scenes with one generated still each, saved as scenes.json. */
export const buildProjectStoryboard = (
  id: string,
  input: {
    scriptText?: string;
    scenes?: StoredScene[];
    illustrate?: boolean;
    mode?: IllustrateMode;
    /** Drawn into every scene image so the scenes match. */
    visualStyleId?: VisualStyleId;
    /** Kinds the planner may give scenes without one (the style card's `defaultSceneKinds`). */
    sceneKinds?: readonly SceneKind[];
  },
): Promise<ProjectStoryboard> =>
  httpClient.post<ProjectStoryboard>(`/studio/projects/${id}/storyboard`, input, {
    timeoutMs: STORYBOARD_TIMEOUT_MS,
  });

export interface SceneImagesResult {
  assets: Asset[];
  failedCount: number;
}

/** Variants are generated in parallel on the server; four can still take a minute. */
const SCENE_IMAGES_TIMEOUT_MS = 180_000;

/**
 * `POST /studio/projects/:id/scene-images`: one to four stills for a scene, in
 * the project's orientation and with the same prompt as the storyboard.
 */
export const generateSceneImages = (
  id: string,
  input: {
    text: string;
    imagePrompt?: string;
    visualStyleId?: VisualStyleId;
    count?: number;
  },
): Promise<SceneImagesResult> =>
  httpClient.post<SceneImagesResult>(`/studio/projects/${id}/scene-images`, input, {
    timeoutMs: SCENE_IMAGES_TIMEOUT_MS,
  });
