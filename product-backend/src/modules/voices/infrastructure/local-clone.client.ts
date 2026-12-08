import { Injectable } from '@nestjs/common';
import {
  SidecarJobClient,
  sidecarEndpointFromEnv,
  type SidecarEndpoint,
} from '../../../common/infrastructure/sidecar/sidecar-job.client';

/** `off`: VOICE_CLONE_URL not set; `down`: set but not answering or without the model. */
export type CloneEngineState = 'off' | 'up' | 'down';

export interface CloneEngineStatus {
  readonly state: CloneEngineState;
  /** cpu or cuda, as the sidecar reports it. */
  readonly device: string | null;
  readonly modelLoaded: boolean;
  readonly model: string | null;
  readonly license: string | null;
}

export const CLONE_TASK = 'clone-tts';
/** A CPU reads about one second of speech every six; long scenes need time. */
const CLONE_MAX_WAIT_MS = 15 * 60_000;
const HEALTH_TIMEOUT_MS = 3_000;
const CACHE_MS = 15_000;

const text = (value: unknown): string | null =>
  typeof value === 'string' && value ? value : null;

export const endpointFromEnv = (): SidecarEndpoint | null =>
  sidecarEndpointFromEnv('VOICE_CLONE_URL', 'VOICE_CLONE_TOKEN');

/** The local cloning sidecar (Chatterbox Multilingual), same job protocol as the render sidecars. */
@Injectable()
export class LocalCloneClient {
  private cached: { at: number; status: CloneEngineStatus } | null = null;

  constructor(
    private readonly jobs: SidecarJobClient = new SidecarJobClient(),
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly endpoint: () => SidecarEndpoint | null = endpointFromEnv,
  ) {}

  async status(fresh = false): Promise<CloneEngineStatus> {
    if (!fresh && this.cached && Date.now() - this.cached.at < CACHE_MS)
      return this.cached.status;
    const status = await this.probe();
    this.cached = { at: Date.now(), status };
    return status;
  }

  /** Reads `text` with the voice of the reference clip; WAV bytes. */
  async synthesize(
    reference: Buffer,
    sentence: string,
    signal?: AbortSignal,
  ): Promise<Buffer> {
    const endpoint = this.endpoint();
    if (!endpoint) throw new Error('VOICE_CLONE_URL is not set.');
    const clip = await this.jobs.run(
      endpoint,
      CLONE_TASK,
      {
        text: sentence,
        language: 'es',
        referenceBase64: reference.toString('base64'),
      },
      CLONE_MAX_WAIT_MS,
      signal,
    );
    return clip.bytes;
  }

  private async probe(): Promise<CloneEngineStatus> {
    const endpoint = this.endpoint();
    const empty = {
      device: null,
      modelLoaded: false,
      model: null,
      license: null,
    };
    if (!endpoint) return { state: 'off', ...empty };
    try {
      const response = await this.fetchImpl(`${endpoint.baseUrl}/health`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
      });
      const body = (await response.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      const ready =
        response.ok &&
        body.ok === true &&
        Array.isArray(body.tasks) &&
        body.tasks.includes(CLONE_TASK);
      return {
        state: ready ? 'up' : 'down',
        device: text(body.device),
        modelLoaded: body.modelLoaded === true,
        model: text(body.model),
        license: text(body.license),
      };
    } catch {
      return { state: 'down', ...empty };
    }
  }
}
