import { httpClient } from '@/common/api/HttpClient';
import type { CaptionWord } from '@/modules/audio/api/audio-tracks.api';
import type { RenderJob, RenderJobPage, RenderJobStatus } from '@/modules/studio/api/render-jobs.api';

/** Mirrors `src/modules/videos/application/video.view.ts` and `render/domain/render-finish.ts` on the server. */

export type VideoStatus = 'draft' | 'rendering' | 'ready' | 'failed';
export type PublishPlatform = 'youtube' | 'tiktok' | 'reels' | 'linkedin';
export type CaptionFont = 'sans' | 'serif' | 'mono';
export type CaptionPosition = 'top' | 'middle' | 'bottom';
export type LogoPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export interface VideoQuality {
  /** Short side in pixels; null keeps the template frame. */
  height: number | null;
  fps: number;
  /** x264 CRF, 16 (sharp, heavy) to 32 (light). */
  crf: number;
}

export interface CaptionStyle {
  burn: boolean;
  font: CaptionFont;
  sizeScale: number;
  position: CaptionPosition;
  color: string;
  highlightColor: string;
  highlight: boolean;
  box: boolean;
  uppercase: boolean;
}

export interface VideoCover {
  atMs: number | null;
  assetId: number | null;
  title: string | null;
}

export interface PublishChapter {
  atMs: number;
  title: string;
}

export interface PlatformCopy {
  title: string;
  description: string;
  hashtags: string[];
  chapters: PublishChapter[];
}

export type VideoPublish = Partial<Record<PublishPlatform, PlatformCopy>>;

/** Mirrors `render/domain/scene-animation.ts`. */
export type AnimationMode = 'none' | 'local' | 'ai' | 'rich';
export type AnimationIntensity = 'suave' | 'media' | 'alta';
export type AnimationProviderId = 'grok' | 'gemini' | 'open-gpu';

/** Mirrors `SceneClipEngineId` in the backend. */
export type SceneClipEngineId = 'local' | 'motion' | 'manim' | 'gpu-video' | 'gpu-avatar' | 'ai-clip';

export interface SceneAnimation {
  mode: AnimationMode;
  /** Preferred clip provider; null takes the first one connected. */
  providerId: AnimationProviderId | null;
  intensity: AnimationIntensity;
}

export type SceneClipStatus = 'none' | 'pending' | 'ready' | 'failed';

export interface SceneClip {
  index: number;
  backgroundId: number | null;
  status: SceneClipStatus;
  clipAssetId: number | null;
  clipUrl: string | null;
  providerId: string | null;
  error: string | null;
  /** How the scene is drawn in a rich render; null is a still that moves. */
  kind: string | null;
}

/** Mirrors `videos/application/video-scene-clips.service.ts`. */
export interface VideoSceneClips {
  providers: AnimationProviderId[];
  maxClips: number;
  stillCount: number;
  clips: SceneClip[];
  /** Engines that can draw scenes now; absent on older servers. */
  engines?: Partial<Record<SceneClipEngineId, boolean>>;
  /** True while the clips are being drawn ahead of the render. */
  prefetching?: boolean;
}

export interface VideoRenderSummary {
  id: string;
  status: RenderJobStatus;
  templateId: string;
  progress: number;
  stage: string;
  createdAt: string;
  hasThumbnail: boolean;
}

export interface VideoSummary {
  id: string;
  title: string;
  status: VideoStatus;
  formats: string[];
  project: { id: string; title: string } | null;
  script: { id: string; title: string } | null;
  audioTrack: { id: string; title: string; mixed: boolean } | null;
  brandKit: { id: string; name: string } | null;
  /** Absent on servers older than the video presenter and avatar picks. */
  presenter?: { id: string; name: string } | null;
  avatar?: { id: string; name: string } | null;
  latestReady: VideoRenderSummary[];
  inProgress: VideoRenderSummary[];
  renderCount: number;
  cutCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface VideoCut {
  id: string;
  title: string;
  startMs: number;
  endMs: number;
  formatId: string;
  reason: string | null;
}

export interface VideoDetail extends VideoSummary {
  lookId: string | null;
  visualStyleId: string | null;
  voiceId: string | null;
  quality: VideoQuality | null;
  captionStyle: CaptionStyle | null;
  cover: VideoCover | null;
  animation: SceneAnimation | null;
  publish: VideoPublish;
  cuts: VideoCut[];
  stale: { script: boolean; audio: boolean; scenes: boolean };
}

export interface VideoPatch {
  title?: string;
  projectId?: string | null;
  scriptId?: string | null;
  audioTrackId?: string | null;
  brandKitId?: string | null;
  presenterId?: string | null;
  avatarId?: string | null;
  /** Scenes made in the Escenas section; they win over the project's scenes. */
  storyboardId?: string | null;
  formats?: string[];
  lookId?: string | null;
  visualStyleId?: string | null;
  voiceId?: string | null;
  quality?: VideoQuality | null;
  captionStyle?: CaptionStyle | null;
  cover?: VideoCover | null;
  animation?: SceneAnimation | null;
  publish?: VideoPublish;
}

export interface TimelineScene {
  index: number;
  text: string;
  backgroundId: number | null;
  startMs: number;
  endMs: number;
  motion?: string;
  transition?: string;
}

export interface VideoTimeline {
  scenes: TimelineScene[];
  words: CaptionWord[];
  durationMs: number;
  audioUrl: string | null;
}

export interface VideoCutInput {
  title?: string;
  startMs?: number;
  endMs?: number;
  formatId?: string;
}

export interface BrandKit {
  id: string;
  name: string;
  logoAssetId: number | null;
  logoPosition: LogoPosition;
  logoOpacity: number;
  logoScale: number;
  introAssetId: number | null;
  outroAssetId: number | null;
  /** `#rrggbb`: cover title box and subtitle highlight. */
  primaryColor: string | null;
  accentColor: string | null;
  fontFamily: CaptionFont | null;
  defaultVoiceId: string | null;
  /** Applied by itself to studio renders and social exports. */
  isDefault: boolean;
  videoCount: number;
  updatedAt: string;
}

export type BrandKitInput = Partial<Omit<BrandKit, 'id' | 'videoCount' | 'updatedAt'>>;

/** The model can take a while to write copy or propose cuts; an image too. */
const AI_TIMEOUT_MS = 180_000;

const base = (id: string) => `/videos/${encodeURIComponent(id)}`;

export const listVideos = (projectId?: string): Promise<VideoSummary[]> =>
  httpClient.get(projectId ? `/videos?projectId=${encodeURIComponent(projectId)}` : '/videos');

export const createVideo = (input: {
  title?: string;
  projectId?: string;
  scriptId?: string;
  audioTrackId?: string;
}): Promise<VideoDetail> => httpClient.post('/videos', input);

export const importProjectVideo = (projectId: string): Promise<VideoDetail> =>
  httpClient.post('/videos/import', { projectId });

export const getVideo = (id: string): Promise<VideoDetail> => httpClient.get(base(id));

export const updateVideo = (id: string, patch: VideoPatch): Promise<VideoDetail> => httpClient.patch(base(id), patch);

export const deleteVideo = (id: string): Promise<void> => httpClient.delete(base(id));

export const getVideoTimeline = (id: string): Promise<VideoTimeline> => httpClient.get(`${base(id)}/timeline`);

export const getVideoSceneClips = (id: string): Promise<VideoSceneClips> => httpClient.get(`${base(id)}/scene-clips`);

/** Draws the scene clips of every format now; the render then only composes. */
export const prefetchVideoSceneClips = (id: string): Promise<{ started: string[] }> =>
  httpClient.post(`${base(id)}/scene-clips/prefetch`, {});

export const renderVideo = (id: string, formats?: string[]): Promise<RenderJob[]> =>
  httpClient.post(`${base(id)}/render`, { formats });

export const listVideoRenders = (id: string): Promise<RenderJob[]> => httpClient.get(`${base(id)}/renders`);

export const listLooseRenders = (cursor?: string | null, limit = 12): Promise<RenderJobPage> => {
  const query = new URLSearchParams({ limit: String(limit) });
  if (cursor) query.set('cursor', cursor);
  return httpClient.get(`/videos/loose-renders?${query.toString()}`);
};

export const addVideoCut = (id: string, input: VideoCutInput): Promise<VideoDetail> =>
  httpClient.post(`${base(id)}/cuts`, input);

export const updateVideoCut = (id: string, cutId: string, input: VideoCutInput): Promise<VideoDetail> =>
  httpClient.patch(`${base(id)}/cuts/${encodeURIComponent(cutId)}`, input);

export const deleteVideoCut = (id: string, cutId: string): Promise<VideoDetail> =>
  httpClient.delete(`${base(id)}/cuts/${encodeURIComponent(cutId)}`);

export const proposeVideoCuts = (id: string): Promise<VideoDetail> =>
  httpClient.post(`${base(id)}/cuts/propose`, undefined, { timeoutMs: AI_TIMEOUT_MS });

export const renderVideoCut = (id: string, cutId: string): Promise<RenderJob> =>
  httpClient.post(`${base(id)}/cuts/${encodeURIComponent(cutId)}/render`);

export const generateVideoCover = (id: string, prompt?: string): Promise<VideoDetail> =>
  httpClient.post(`${base(id)}/cover/generate`, { prompt }, { timeoutMs: AI_TIMEOUT_MS });

export const generateVideoPublish = (id: string, platform: PublishPlatform): Promise<VideoDetail> =>
  httpClient.post(`${base(id)}/publish/generate`, { platform }, { timeoutMs: AI_TIMEOUT_MS });

export const listBrandKits = (): Promise<BrandKit[]> => httpClient.get('/brand-kits');

export const createBrandKit = (input: BrandKitInput): Promise<BrandKit> => httpClient.post('/brand-kits', input);

export const updateBrandKit = (id: string, input: BrandKitInput): Promise<BrandKit> =>
  httpClient.patch(`/brand-kits/${encodeURIComponent(id)}`, input);

export const deleteBrandKit = (id: string): Promise<void> => httpClient.delete(`/brand-kits/${encodeURIComponent(id)}`);
