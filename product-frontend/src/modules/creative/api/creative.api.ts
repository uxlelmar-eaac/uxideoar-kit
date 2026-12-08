import { httpClient } from '@/common/api/HttpClient';
import type { PublishPlatform, VideoPublish } from '@/modules/video/api/videos.api';

export type VerticalId = 'general' | 'educacion' | 'capacitacion' | 'marketing';

export interface Vertical {
  id: VerticalId;
  label: string;
  description: string;
  audience: string;
  structure: string;
  cta: string;
  tone: string;
  recommendedTemplates: string[];
}

export interface VideoTemplate {
  id: string;
  label: string;
  description: string;
  durationSeconds: number;
  secondsPerScene: number;
  formatId: string;
  renderTemplateId: string;
  visualStyleId: string | null;
  cta: string;
  structure: string;
  verticals: VerticalId[];
}

export interface CreativeCatalog {
  verticals: Vertical[];
  templates: VideoTemplate[];
}

export interface ProjectCreative {
  projectId: string;
  vertical: VerticalId | null;
  effectiveVertical: VerticalId;
  templateId: string | null;
  presenterId: string | null;
  researchId: string | null;
}

export type ProjectCreativePatch = Partial<Pick<ProjectCreative, 'vertical' | 'templateId' | 'presenterId'>>;

export type PresenterVoiceProvider = 'edge' | 'elevenlabs';

export interface Presenter {
  id: string;
  name: string;
  voiceProvider: PresenterVoiceProvider;
  voiceId: string;
  portraitAssetId: number | null;
  consentAt: string | null;
  updatedAt: string;
}

export interface PresenterInput {
  name?: string;
  voiceProvider?: PresenterVoiceProvider;
  voiceId?: string;
  portraitAssetId?: number | null;
  consentConfirmed?: boolean;
}

export type SocialAspect = '9:16' | '1:1' | '16:9';

export interface SocialExportResult {
  videoId: string;
  jobs: Array<{ id: string; templateId: string; status: string }>;
  publish: VideoPublish;
  publishErrors: Partial<Record<PublishPlatform, string>>;
}

/** Writing copy for several platforms and queuing renders can take a while. */
const SLOW_TIMEOUT_MS = 240_000;

export const getCreativeCatalog = (): Promise<CreativeCatalog> => httpClient.get('/creative/catalog');

export const getCreativeProfile = (): Promise<{ vertical: VerticalId }> => httpClient.get('/creative/profile');

export const setCreativeProfile = (vertical: VerticalId): Promise<{ vertical: VerticalId }> =>
  httpClient.put('/creative/profile', { vertical });

export const getProjectCreative = (projectId: string): Promise<ProjectCreative> =>
  httpClient.get(`/creative/projects/${projectId}`);

export const setProjectCreative = (projectId: string, patch: ProjectCreativePatch): Promise<ProjectCreative> =>
  httpClient.patch(`/creative/projects/${projectId}`, patch);

/** The research that keeps the project's own sources; made on first use. */
export const ensureSourcesResearch = (projectId: string): Promise<{ researchId: string }> =>
  httpClient.post(`/creative/projects/${projectId}/sources-research`);

export const rewriteScene = (
  projectId: string,
  index: number,
  instruction?: string,
): Promise<{ index: number; text: string }> =>
  httpClient.post(
    `/creative/projects/${projectId}/scenes/rewrite`,
    { index, ...(instruction ? { instruction } : {}) },
    { timeoutMs: SLOW_TIMEOUT_MS },
  );

export const listPresenters = (): Promise<Presenter[]> => httpClient.get('/presenters');

export const getPresenterCapabilities = (): Promise<{ gpuAvatar: boolean }> =>
  httpClient.get('/presenters/capabilities');

export const createPresenter = (input: PresenterInput): Promise<Presenter> => httpClient.post('/presenters', input);

export const updatePresenter = (id: string, input: PresenterInput): Promise<Presenter> =>
  httpClient.patch(`/presenters/${id}`, input);

export const deletePresenter = (id: string): Promise<void> => httpClient.delete(`/presenters/${id}`);

export const exportForSocial = (
  projectId: string,
  input: { aspects: SocialAspect[]; burnSubtitles: boolean; platforms: PublishPlatform[] },
): Promise<SocialExportResult> =>
  httpClient.post(`/videos/social-export/${projectId}`, input, { timeoutMs: SLOW_TIMEOUT_MS });

export interface GeneratedPortrait {
  asset: { id: number; name: string };
  routeId: string;
  costUsd: number;
  transparent: boolean;
}

/** A transparent front bust on the cheapest image route, saved to the library (AV-6.1). */
export const generatePresenterPortrait = (input: {
  description: string;
  stylePreset?: string;
}): Promise<GeneratedPortrait> =>
  httpClient.post('/presenters/portrait/generate', input, { timeoutMs: SLOW_TIMEOUT_MS });

/** Copy of an approved avatar shot as a library image, with no link back (AV-6.2). */
export const portraitFromAvatarShot = (avatarId: string, shotId: string): Promise<{ id: number; name: string }> =>
  httpClient.post('/presenters/portrait/from-shot', { avatarId, shotId });
