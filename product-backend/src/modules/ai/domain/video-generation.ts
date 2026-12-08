/**
 * Turns a scene still into a short clip (image to video), using the user's
 * own key. OpenAI is not here: its Videos API (Sora 2) was shut down on
 * 2026-09-24, and Gemini's Veo 3.1 Preview on 2026-10-22 (replaced by Omni).
 * `open-gpu` is the deployment's own worker with open weights (ADR-003): it
 * needs no user key and is offered only when `GPU_WORKER_URL` is set.
 */
import type { ImageOrientation } from './image-generation';

export const VIDEO_PROVIDER_IDS = ['grok', 'gemini', 'open-gpu'] as const;

/** Wan 2.2 TI2V-5B fits one 24 GB card; `GPU_VIDEO_MODEL` picks another allowed model. */
export const DEFAULT_OPEN_GPU_MODEL = 'wan2.2-ti2v-5b';

export type VideoProviderId = (typeof VIDEO_PROVIDER_IDS)[number];

export const isVideoProviderId = (value: unknown): value is VideoProviderId =>
  typeof value === 'string' && (VIDEO_PROVIDER_IDS as readonly string[]).includes(value);

/** Both providers take 3 to 15 s; a background loop never needs more than 10. */
export const MIN_CLIP_SECONDS = 4;
export const MAX_CLIP_SECONDS = 10;
export const DEFAULT_CLIP_SECONDS = 8;

export const MIN_MOTION_PROMPT = 3;
export const MAX_MOTION_PROMPT = 1500;

export class VideoGenerationRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'VideoGenerationRuleViolationError';
  }
}

/** The clip model for a provider. The text model on the connection is not used. */
export const videoModelFor = (providerId: VideoProviderId): string => {
  if (providerId === 'open-gpu') return process.env.GPU_VIDEO_MODEL?.trim() || DEFAULT_OPEN_GPU_MODEL;
  return providerId === 'gemini' ? 'gemini-omni-1.2-flash' : 'grok-imagine-video-1.5';
};

/** Whole seconds inside what both providers accept. */
export const clipSecondsFor = (wanted: number | null | undefined): number => {
  const value = wanted && Number.isFinite(wanted) ? Math.round(wanted) : DEFAULT_CLIP_SECONDS;
  return Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, value));
};

/**
 * Omni only knows 16:9 and 9:16, so a square frame asks for landscape and the
 * render crops it. Grok follows the still and ignores the field.
 */
export const videoAspectFor = (orientation: ImageOrientation): '16:9' | '9:16' =>
  orientation === 'portrait' ? '9:16' : '16:9';

/** Omni speaks the native API; the stored base is its OpenAI-compatible path. */
export const geminiNativeBase = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '').replace(/\/openai$/, '');

export const assertMotionPrompt = (prompt: string): string => {
  const trimmed = prompt.trim();
  if (trimmed.length < MIN_MOTION_PROMPT) {
    throw new VideoGenerationRuleViolationError(
      'motion_prompt',
      'El movimiento de la escena necesita al menos 3 caracteres.',
    );
  }
  return trimmed.slice(0, MAX_MOTION_PROMPT);
};

export const clipNameFromPrompt = (prompt: string): string => {
  const words = prompt
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, 40);
  return `${words.length > 0 ? words : 'escena'} animada.mp4`;
};

/** State of one generation, whatever the provider calls it. */
export type VideoJobState =
  | { readonly state: 'pending' }
  | { readonly state: 'done'; readonly url: string | null; readonly b64: string | null; readonly seconds: number | null }
  | { readonly state: 'failed'; readonly message: string };

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const errorMessage = (body: Record<string, unknown>): string | null => {
  const error = body.error;
  if (typeof error === 'string' && error.trim()) return error;
  const message = record(error).message;
  return typeof message === 'string' && message.trim() ? message : null;
};

/** `POST /v1/videos/generations` answers with the id to poll. */
export const parseGrokStart = (body: unknown): string => {
  const parsed = record(body);
  const fault = errorMessage(parsed);
  if (fault) throw new VideoGenerationRuleViolationError('video_provider', fault);
  const id = parsed.request_id;
  if (typeof id === 'string' && id.length > 0) return id;
  throw new VideoGenerationRuleViolationError('video_provider', 'El proveedor no devolvió un trabajo de video.');
};

/** `GET /v1/videos/{id}`: `pending`, `done` with `video.url`, `failed` or `expired`. */
export const parseGrokStatus = (body: unknown): VideoJobState => {
  const parsed = record(body);
  const status = parsed.status;
  if (status === 'done') {
    const video = record(parsed.video);
    const url = typeof video.url === 'string' && video.url.startsWith('https://') ? video.url : null;
    if (!url) return { state: 'failed', message: 'El proveedor no devolvió el video.' };
    if (video.respect_moderation === false) {
      return { state: 'failed', message: 'El proveedor bloqueó el video por moderación.' };
    }
    const seconds = typeof video.duration === 'number' && video.duration > 0 ? video.duration : null;
    return { state: 'done', url, b64: null, seconds };
  }
  if (status === 'failed' || status === 'expired') {
    return { state: 'failed', message: errorMessage(parsed) ?? `El video terminó como ${status}.` };
  }
  const fault = errorMessage(parsed);
  if (fault) return { state: 'failed', message: fault };
  return { state: 'pending' };
};

/**
 * An Omni interaction. REST carries the clip in `steps[].content[]` as a
 * `video` part in base64; an unfinished one is polled by its id.
 */
export const parseGeminiInteraction = (body: unknown): VideoJobState & { readonly id?: string } => {
  const parsed = record(body);
  const fault = errorMessage(parsed);
  if (fault) return { state: 'failed', message: fault };
  const id = typeof parsed.id === 'string' ? parsed.id : undefined;
  const steps = Array.isArray(parsed.steps) ? parsed.steps : [];
  for (const step of steps) {
    const content = record(step).content;
    if (!Array.isArray(content)) continue;
    for (const part of content) {
      const item = record(part);
      if (item.type !== 'video') continue;
      if (typeof item.data === 'string' && item.data.length > 0) {
        return { state: 'done', url: null, b64: item.data, seconds: null, id };
      }
      if (typeof item.uri === 'string' && item.uri.startsWith('https://')) {
        return { state: 'done', url: item.uri, b64: null, seconds: null, id };
      }
    }
  }
  const status = parsed.status;
  if (status === 'failed' || status === 'cancelled' || status === 'incomplete') {
    return { state: 'failed', message: `El video terminó como ${String(status)}.` };
  }
  if (status === 'completed') {
    return { state: 'failed', message: 'El proveedor no devolvió el video.' };
  }
  return { state: 'pending', id };
};
