/**
 * Render jobs as the backend exposes them.
 *
 * The types mirror `src/modules/render/domain/render-job.type.ts` and
 * `render-template.ts` on the server side: no extra fields, nothing invented.
 */
import { httpClient } from '@/common/api/HttpClient';
import type { VisualStyleId } from '../lib/visualStyles';
import type { SceneKind, SceneSpec } from '../lib/sceneKind';
import type { SceneMotion, SceneTextPosition, SceneTransition } from '../lib/studioScene';

export type RenderJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export type RenderArtifactKind = 'VIDEO' | 'THUMBNAIL' | 'MANIFEST' | 'SUBTITLES';

export interface RenderArtifact {
  kind: RenderArtifactKind;
  relativePath: string;
  byteSize: number;
  checksumSha256: string;
}

export interface RenderJobSource {
  templateId: string;
  scriptText: string;
  voiceEnabled: boolean;
}

export interface RenderJob {
  id: string;
  status: RenderJobStatus;
  source: RenderJobSource;
  artifacts: RenderArtifact[];
  failureReason: string | null;
  /** Render progress from 0 to 100. */
  progress: number;
  /** Current stage (`queued`, `voice`, `frames`, `finishing`, `muxing`, `done`). */
  stage: string;
  /** Workshop video and cut that queued it; absent on renders made elsewhere. */
  videoId?: string;
  cutId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RenderTemplateFrame {
  width: number;
  height: number;
  background: string;
  textColor: string;
  fontSize: number;
  maxCharsPerLine: number;
  maxLines: number;
}

export interface RenderTemplate {
  id: string;
  name: string;
  description: string;
  frame: RenderTemplateFrame;
  voiceRecommended: boolean;
}

export interface RenderJobPage {
  jobs: RenderJob[];
  nextCursor: string | null;
}

export interface RenderSceneInput {
  text: string;
  backgroundId?: number | null;
  /** 1–30. Absent means the engine splits the scene by text length. */
  durationSeconds?: number;
  /** Silence before the voice of this scene, 0 to 4000 ms. */
  voicePauseMs?: number;
  motion?: SceneMotion;
  transition?: SceneTransition;
  textPosition?: SceneTextPosition;
  /** What the still shows; animated renders describe the clip with it. */
  imagePrompt?: string;
  /** What moves during the scene, for animated renders. */
  action?: string;
  /** What draws the scene in a rich render; absent is a still. */
  kind?: SceneKind;
  spec?: SceneSpec;
}

export interface CreateRenderJobInput {
  /** Library audio asset used as background music. */
  musicAssetId?: number;
  templateId: string;
  scriptText: string;
  voiceEnabled?: boolean;
  voiceId?: string;
  /** Picture treatment. Absent keeps the plain look. */
  lookId?: 'plano' | 'barra' | 'fijo' | 'mono' | 'calido';
  /** Visual style (holograma, acuarela…). Absent keeps the look's own colour. */
  visualStyleId?: VisualStyleId;
  /** Library narration audio. When set, the engine skips TTS. */
  narrationAssetId?: number;
  /** Thematic style card (skill). */
  styleId?: string;
  /** Linked studio project. */
  studioProjectId?: string;
  /** Mixed audio workshop track; the server takes voice, music, ducking and captions from it. */
  audioTrackId?: string;
  /** Scenes edited in the studio; otherwise the backend derives them from the script. */
  scenes?: RenderSceneInput[];
}

/** Fallback while the catalog is loading or unreachable. */
export const DEFAULT_TEMPLATE_ID = 'explainer-horizontal';

/** A job that will not change on its own anymore. */
export const isRenderJobClosed = (status: RenderJobStatus): boolean =>
  status === 'SUCCEEDED' || status === 'FAILED' || status === 'CANCELLED';

export const createRenderJob = (input: CreateRenderJobInput): Promise<RenderJob> =>
  httpClient.post<RenderJob>('/render-jobs', input);

export const getRenderJob = (id: string): Promise<RenderJob> =>
  httpClient.get<RenderJob>(`/render-jobs/${id}`);

/** Cancels a QUEUED or RUNNING job. Terminal jobs return 409 from the API. */
export const cancelRenderJob = (id: string): Promise<RenderJob> =>
  httpClient.post<RenderJob>(`/render-jobs/${id}/cancel`, {});

/** Queues a FAILED or CANCELLED job again; answers with the new job. */
export const retryRenderJob = (id: string): Promise<RenderJob> =>
  httpClient.post<RenderJob>(`/render-jobs/${id}/retry`, {});

/** Replaces the SUBTITLES artifact text without re-encoding the video. */
export const patchRenderSubtitles = (
  id: string,
  srt: string,
): Promise<{ ok: true }> =>
  httpClient.put<{ ok: true }>(`/render-jobs/${id}/subtitles`, { srt });

/** Burns the current SRT onto the VIDEO artifact. */
export const reburnRenderSubtitles = (id: string): Promise<RenderJob> =>
  httpClient.post<RenderJob>(`/render-jobs/${id}/reburn-subtitles`, {});

/** The catalog lives in the backend: this only reads it. */
export const getRenderTemplates = (): Promise<RenderTemplate[]> =>
  httpClient.get<RenderTemplate[]>('/render-jobs/templates');

export const listRenderJobs = (
  options: { limit?: number; cursor?: string } = {},
): Promise<RenderJobPage> => {
  const query = new URLSearchParams();
  if (options.limit !== undefined) {
    query.set('limit', String(options.limit));
  }
  if (options.cursor) {
    query.set('cursor', options.cursor);
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return httpClient.get<RenderJobPage>(`/render-jobs${suffix}`);
};

/**
 * URL the browser uses for `<video src>` and downloads. Relative on purpose:
 * it stays on the frontend origin, where Next proxies it to the API, so the
 * CSP (`media-src 'self'`) allows it and the session cookie travels along.
 */
export const renderArtifactUrl = (jobId: string, kind: RenderArtifactKind): string =>
  `/backend/render-jobs/${jobId}/artifacts/${kind}`;

/** Tone the drafted script should have; the backend owns the wording. */
export type ScriptDraftTone = 'didactico' | 'cercano' | 'directo';

export interface ScriptDraftRequest {
  topic: string;
  tone?: ScriptDraftTone;
  durationSeconds?: number;
  styleId?: string;
  /** Research picked in Guion (previous project or uploaded file): no new research runs. */
  research?: string;
  /** Studio project: its niche, template and own sources guide the draft. */
  projectId?: string;
}

/** A source the draft cites as `[n]`. */
export interface ScriptCitation {
  n: number;
  title: string;
  url: string | null;
}

export interface ScriptDraft {
  scriptText: string;
  wordCount: number;
  estimatedSeconds: number;
  tone: ScriptDraftTone;
  /** The subscription failed and the user's API key wrote the script. */
  notice?: 'subscription_fallback';
  citations?: ScriptCitation[];
}

/** A subscription agent runs on the server and may take up to 180 s per draft. */
const DRAFT_TIMEOUT_MS = 190_000;

/** `POST /render-jobs/scripts`: a topic in, a narrated script out. */
export const draftScript = async (request: ScriptDraftRequest): Promise<ScriptDraft> =>
  httpClient.post<ScriptDraft>('/render-jobs/scripts', request, { timeoutMs: DRAFT_TIMEOUT_MS });

/** Three hooks for the same topic. The studio lets the user pick one. */
export const draftAngles = async (
  request: ScriptDraftRequest,
): Promise<{ angles: [string, string, string] }> =>
  httpClient.post<{ angles: [string, string, string] }>('/render-jobs/scripts/angles', request, {
    timeoutMs: DRAFT_TIMEOUT_MS,
  });
