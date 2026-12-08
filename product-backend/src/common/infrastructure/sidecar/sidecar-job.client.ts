import { isSidecarSwitchedOff } from './sidecar-switches';

/**
 * One protocol for every render sidecar (motion, manim, gpu): submit a job,
 * poll it, download the MP4. The sidecars are separate services so their
 * licences and native dependencies never ship inside the API image.
 *
 *   POST /v1/jobs              { task, ...payload } -> { id }
 *   GET  /v1/jobs/:id          -> { status, error?, seconds?, framesPerSecond? }
 *   GET  /v1/jobs/:id/result   -> video/mp4
 *   GET  /health               -> { ok, tasks[] }
 */

export class SidecarJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SidecarJobError';
  }
}

export interface SidecarEndpoint {
  readonly baseUrl: string;
  /** Bearer token; empty when the sidecar is on a private network without one. */
  readonly token: string;
}

export interface SidecarClip {
  readonly bytes: Buffer;
  readonly seconds: number | null;
  readonly framesPerSecond: number | null;
}

export interface SidecarHealth {
  readonly ok: boolean;
  readonly tasks: readonly string[];
}

export type SidecarJobStatus =
  | { readonly status: 'pending' }
  | { readonly status: 'done'; readonly seconds: number | null; readonly framesPerSecond: number | null }
  | { readonly status: 'failed'; readonly error: string };

const REQUEST_TIMEOUT_MS = 30_000;
const DOWNLOAD_TIMEOUT_MS = 120_000;
const HEALTH_TIMEOUT_MS = 3_000;
const DEFAULT_POLL_INTERVAL_MS = 2_000;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

const positiveNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

export const parseSidecarStatus = (body: unknown): SidecarJobStatus => {
  const parsed = record(body);
  if (parsed.status === 'done') {
    return {
      status: 'done',
      seconds: positiveNumber(parsed.seconds),
      framesPerSecond: positiveNumber(parsed.framesPerSecond),
    };
  }
  if (parsed.status === 'failed') {
    const error = typeof parsed.error === 'string' && parsed.error.trim() ? parsed.error : 'The sidecar job failed.';
    return { status: 'failed', error: error.slice(0, 300) };
  }
  return { status: 'pending' };
};

export const trimBaseUrl = (baseUrl: string): string => baseUrl.replace(/\/+$/, '');

/** Endpoint from two env vars; null when the URL is not set or ROOT switched the engine off. */
export const sidecarEndpointFromEnv = (urlVar: string, tokenVar: string): SidecarEndpoint | null => {
  const baseUrl = process.env[urlVar]?.trim();
  if (!baseUrl || isSidecarSwitchedOff(urlVar)) return null;
  return { baseUrl: trimBaseUrl(baseUrl), token: process.env[tokenVar]?.trim() ?? '' };
};

export class SidecarJobClient {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    private readonly now: () => number = Date.now,
    private readonly pollIntervalMs: number = DEFAULT_POLL_INTERVAL_MS,
  ) {}

  /** Submits the job and returns its id, so a caller can store it and resume polling. */
  async submit(endpoint: SidecarEndpoint, task: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
    const body = await this.json(`${endpoint.baseUrl}/v1/jobs`, {
      method: 'POST',
      headers: { ...this.auth(endpoint), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, task }),
      signal: this.timeout(REQUEST_TIMEOUT_MS, signal),
    });
    const id = record(body).id;
    if (typeof id !== 'string' || id.length === 0) throw new SidecarJobError('The sidecar did not return a job id.');
    return id;
  }

  /** Polls a submitted job until it ends, then downloads the clip. */
  async await(endpoint: SidecarEndpoint, id: string, maxWaitMs: number, signal?: AbortSignal): Promise<SidecarClip> {
    const deadline = this.now() + maxWaitMs;
    const jobUrl = `${endpoint.baseUrl}/v1/jobs/${encodeURIComponent(id)}`;
    for (;;) {
      if (signal?.aborted) throw new SidecarJobError('The sidecar job was cancelled.');
      const state = parseSidecarStatus(
        await this.json(jobUrl, { headers: this.auth(endpoint), signal: this.timeout(REQUEST_TIMEOUT_MS, signal) }),
      );
      if (state.status === 'failed') throw new SidecarJobError(state.error);
      if (state.status === 'done') {
        const response = await this.fetchImpl(`${jobUrl}/result`, {
          headers: this.auth(endpoint),
          signal: this.timeout(DOWNLOAD_TIMEOUT_MS, signal),
        });
        if (!response.ok) throw new SidecarJobError('The sidecar clip could not be downloaded.');
        return {
          bytes: Buffer.from(await response.arrayBuffer()),
          seconds: state.seconds,
          framesPerSecond: state.framesPerSecond,
        };
      }
      if (this.now() >= deadline) throw new SidecarJobError('The sidecar took too long to render the scene.');
      await this.sleep(this.pollIntervalMs);
    }
  }

  async run(
    endpoint: SidecarEndpoint,
    task: string,
    payload: Record<string, unknown>,
    maxWaitMs: number,
    signal?: AbortSignal,
  ): Promise<SidecarClip> {
    const id = await this.submit(endpoint, task, payload, signal);
    return this.await(endpoint, id, maxWaitMs, signal);
  }

  /** Never throws: an unreachable sidecar is simply not healthy. */
  async health(endpoint: SidecarEndpoint): Promise<SidecarHealth> {
    try {
      const response = await this.fetchImpl(`${endpoint.baseUrl}/health`, {
        headers: this.auth(endpoint),
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      if (!response.ok) return { ok: false, tasks: [] };
      const body = record(await response.json().catch(() => null));
      const tasks = Array.isArray(body.tasks) ? body.tasks.filter((task): task is string => typeof task === 'string') : [];
      return { ok: body.ok === true, tasks };
    } catch {
      return { ok: false, tasks: [] };
    }
  }

  private auth(endpoint: SidecarEndpoint): Record<string, string> {
    return endpoint.token ? { Authorization: `Bearer ${endpoint.token}` } : {};
  }

  private async json(url: string, init: RequestInit): Promise<unknown> {
    const response = await this.fetchImpl(url, init);
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const detail = record(body).error;
      throw new SidecarJobError(
        typeof detail === 'string' && detail ? `The sidecar refused the job: ${detail.slice(0, 200)}` : `The sidecar answered ${response.status}.`,
      );
    }
    return body;
  }

  private timeout(ms: number, signal?: AbortSignal): AbortSignal {
    const limit = AbortSignal.timeout(ms);
    return signal ? AbortSignal.any([limit, signal]) : limit;
  }
}
