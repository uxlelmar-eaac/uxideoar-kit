import {
  geminiNativeBase,
  parseGeminiInteraction,
  parseGrokStart,
  parseGrokStatus,
  videoModelFor,
  type VideoJobState,
  type VideoProviderId,
} from '../domain/video-generation';

export class VideoGenerationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VideoGenerationRequestError';
  }
}

export interface VideoCredentials {
  readonly providerId: VideoProviderId;
  readonly apiKey: string;
  readonly baseUrl: string;
}

export interface VideoRequest {
  readonly image: Buffer;
  readonly mimeType: string;
  readonly prompt: string;
  readonly seconds: number;
  readonly aspectRatio: '16:9' | '9:16';
}

export interface GeneratedClip {
  readonly bytes: Buffer;
  /** What the provider reports; null when it does not say. */
  readonly seconds: number | null;
  /** Frame rate of the clip when the provider says; the render skips interpolation from 30 up. */
  readonly framesPerSecond?: number | null;
}

/** One clip provider: sends the still, waits and returns the MP4. */
export interface VideoProviderAdapter {
  generate(credentials: VideoCredentials, request: VideoRequest, signal?: AbortSignal): Promise<GeneratedClip>;
}

const REQUEST_TIMEOUT_MS = 60_000;
/** Omni answers the clip in the same request: it can take minutes. */
const GEMINI_TIMEOUT_MS = 6 * 60_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
/** Image-to-video takes 30 s to a few minutes; past this the scene falls back to local motion. */
const MAX_WAIT_MS = 8 * 60_000;
const POLL_INTERVAL_MS = 5_000;

export const trimBase = (baseUrl: string): string => baseUrl.replace(/\/+$/, '');

/** HTTP plumbing the cloud adapters share: JSON calls, polling and the final download. */
export class VideoHttp {
  constructor(
    readonly fetchImpl: typeof fetch,
    readonly sleep: (ms: number) => Promise<void>,
    readonly now: () => number,
  ) {}

  async poll(check: () => Promise<VideoJobState>, signal?: AbortSignal): Promise<VideoJobState> {
    const deadline = this.now() + MAX_WAIT_MS;
    for (;;) {
      if (signal?.aborted) throw new VideoGenerationRequestError('Se canceló la animación.');
      const state = await check();
      if (state.state !== 'pending') return state;
      if (this.now() >= deadline) {
        throw new VideoGenerationRequestError('El proveedor tardó demasiado en animar la escena.');
      }
      await this.sleep(POLL_INTERVAL_MS);
    }
  }

  async deliver(state: VideoJobState, downloadHeaders: Record<string, string>, signal?: AbortSignal): Promise<GeneratedClip> {
    if (state.state === 'failed') throw new VideoGenerationRequestError(state.message);
    if (state.state !== 'done') throw new VideoGenerationRequestError('El video no terminó.');
    if (state.b64) return { bytes: Buffer.from(state.b64, 'base64'), seconds: state.seconds };
    if (!state.url) throw new VideoGenerationRequestError('El proveedor no devolvió el video.');
    const response = await this.fetchImpl(state.url, {
      headers: downloadHeaders,
      signal: this.timeout(DOWNLOAD_TIMEOUT_MS, signal),
    });
    if (!response.ok) throw new VideoGenerationRequestError('No se pudo descargar el video generado.');
    return { bytes: Buffer.from(await response.arrayBuffer()), seconds: state.seconds };
  }

  async json(url: string, init: RequestInit): Promise<unknown> {
    const response = await this.fetchImpl(url, init);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const error = (body as { error?: { message?: unknown } | string } | null)?.error;
      const detail = typeof error === 'string' ? error : typeof error?.message === 'string' ? error.message : null;
      throw new VideoGenerationRequestError(
        detail ? `El proveedor de video rechazó el pedido: ${detail.slice(0, 200)}` : 'El proveedor de video rechazó el pedido.',
      );
    }
    return body;
  }

  timeout(ms: number, signal?: AbortSignal): AbortSignal {
    const limit = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([limit, signal]) : limit;
  }
}

export class GrokVideoAdapter implements VideoProviderAdapter {
  constructor(private readonly http: VideoHttp) {}

  async generate(credentials: VideoCredentials, request: VideoRequest, signal?: AbortSignal): Promise<GeneratedClip> {
    const base = trimBase(credentials.baseUrl);
    const authorization = `Bearer ${credentials.apiKey}`;
    const started = await this.http.json(`${base}/videos/generations`, {
      method: 'POST',
      headers: { Authorization: authorization, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: videoModelFor('grok'),
        prompt: request.prompt,
        image: { url: `data:${request.mimeType};base64,${request.image.toString('base64')}` },
        duration: request.seconds,
        resolution: '720p',
      }),
      signal: this.http.timeout(REQUEST_TIMEOUT_MS, signal),
    });
    const id = parseGrokStart(started);
    const state = await this.http.poll(
      () =>
        this.http
          .json(`${base}/videos/${encodeURIComponent(id)}`, {
            headers: { Authorization: authorization },
            signal: this.http.timeout(REQUEST_TIMEOUT_MS, signal),
          })
          .then(parseGrokStatus),
      signal,
    );
    return this.http.deliver(state, {}, signal);
  }
}

export class GeminiVideoAdapter implements VideoProviderAdapter {
  constructor(private readonly http: VideoHttp) {}

  async generate(credentials: VideoCredentials, request: VideoRequest, signal?: AbortSignal): Promise<GeneratedClip> {
    const base = geminiNativeBase(credentials.baseUrl);
    const body = await this.http.json(`${base}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': credentials.apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: videoModelFor('gemini'),
        input: [
          { type: 'image', data: request.image.toString('base64'), mime_type: request.mimeType },
          { type: 'text', text: request.prompt },
        ],
        response_format: { type: 'video', aspect_ratio: request.aspectRatio, duration: `${request.seconds}s` },
      }),
      signal: this.http.timeout(GEMINI_TIMEOUT_MS, signal),
    });
    const first = parseGeminiInteraction(body);
    const id = first.id;
    const state =
      first.state === 'pending' && id
        ? await this.http.poll(
            () =>
              this.http
                .json(`${base}/interactions/${encodeURIComponent(id)}`, {
                  headers: { 'x-goog-api-key': credentials.apiKey },
                  signal: this.http.timeout(REQUEST_TIMEOUT_MS, signal),
                })
                .then(parseGeminiInteraction),
            signal,
          )
        : first;
    const done = state.state === 'done' ? { ...state, seconds: state.seconds ?? request.seconds } : state;
    return this.http.deliver(done, { 'x-goog-api-key': credentials.apiKey }, signal);
  }
}
