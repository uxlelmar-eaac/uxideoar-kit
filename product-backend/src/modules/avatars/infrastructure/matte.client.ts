import { Injectable } from '@nestjs/common';
import {
  SidecarJobClient,
  sidecarEndpointFromEnv,
  type SidecarEndpoint,
} from '../../../common/infrastructure/sidecar/sidecar-job.client';

export interface MatteResult {
  readonly png: Buffer;
  readonly valid: boolean;
  readonly reasons: readonly string[];
  readonly model: string;
}

export interface LikenessResult {
  readonly score: number;
  readonly method: string;
}

export class MatteUnavailableError extends Error {
  constructor(
    message = 'El motor de recorte de fondo no está conectado (MATTE_URL).',
  ) {
    super(message);
    this.name = 'MatteUnavailableError';
  }
}

const MATTE_TIMEOUT_MS = 240_000;

/** Why fetch never got an answer: down, not published to this host, or too slow. */
export function unreachableMessage(
  endpoint: SidecarEndpoint,
  error: unknown,
): string {
  // DOMException (timeouts) is not always an `Error` instance, so read fields.
  const failure = error as {
    name?: unknown;
    cause?: { code?: unknown };
  } | null;
  const name = typeof failure?.name === 'string' ? failure.name : '';
  const cause = failure?.cause;
  const code = typeof cause?.code === 'string' ? cause.code : '';
  if (name === 'TimeoutError' || name === 'AbortError')
    return 'El motor de recorte de fondo tardó demasiado y se canceló.';
  const why = code ? ` (${code})` : '';
  return `El motor de recorte de fondo no responde en ${endpoint.baseUrl}${why}. Levántalo en Preparación y pulsa Regenerar.`;
}
const GPU_MATTE_WAIT_MS = 5 * 60_000;

/**
 * Background removal and checks for every shot (AV-1.6 to AV-1.9). The CPU
 * sidecar always cleans, frames and validates; when the GPU worker offers
 * the `matte` task it cuts first and the sidecar keeps that alpha.
 */
@Injectable()
export class MatteClient {
  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly jobs: SidecarJobClient = new SidecarJobClient(),
  ) {}

  endpoint(): SidecarEndpoint | null {
    return sidecarEndpointFromEnv('MATTE_URL', 'MATTE_TOKEN');
  }

  async isReady(): Promise<boolean> {
    const endpoint = this.endpoint();
    return endpoint !== null && (await this.jobs.health(endpoint)).ok;
  }

  /** Fails fast, before a paid image is generated, when the engine is down. */
  async assertReady(): Promise<void> {
    const endpoint = this.endpoint();
    if (!endpoint) throw new MatteUnavailableError();
    if (!(await this.jobs.health(endpoint)).ok)
      throw new MatteUnavailableError(
        unreachableMessage(endpoint, new Error('health')),
      );
  }

  async matte(
    image: Buffer,
    framing: string,
    backdropHex: string | null,
  ): Promise<MatteResult> {
    const endpoint = this.endpoint();
    if (!endpoint) throw new MatteUnavailableError();
    const input = (await this.gpuCut(image)) ?? image;
    const query = new URLSearchParams({
      framing,
      ...(backdropHex ? { backdrop: backdropHex } : {}),
    });
    const body = await this.post(
      endpoint,
      `/v1/matte?${query.toString()}`,
      input,
      'application/octet-stream',
    );
    if (typeof body.pngBase64 !== 'string')
      throw new MatteUnavailableError(
        'El motor de recorte no devolvió imagen.',
      );
    return {
      png: Buffer.from(body.pngBase64, 'base64'),
      valid: body.valid === true,
      reasons: Array.isArray(body.reasons) ? body.reasons.map(String) : [],
      model: typeof body.model === 'string' ? body.model : 'desconocido',
    };
  }

  async likeness(
    anchor: Buffer,
    shot: Buffer,
    kind: string,
  ): Promise<LikenessResult> {
    const endpoint = this.endpoint();
    if (!endpoint) throw new MatteUnavailableError();
    const body = await this.post(
      endpoint,
      '/v1/similarity',
      Buffer.from(
        JSON.stringify({
          anchorBase64: anchor.toString('base64'),
          shotBase64: shot.toString('base64'),
          kind,
        }),
      ),
      'application/json',
    );
    return {
      score: Number(body.score ?? 0),
      method: typeof body.method === 'string' ? body.method : 'desconocido',
    };
  }

  /** RGBA cut from the GPU worker when it offers `matte`; null otherwise or on any failure. */
  private async gpuCut(image: Buffer): Promise<Buffer | null> {
    const gpu = sidecarEndpointFromEnv('GPU_WORKER_URL', 'GPU_WORKER_TOKEN');
    if (!gpu || !(await this.jobs.health(gpu)).tasks.includes('matte'))
      return null;
    try {
      const result = await this.jobs.run(
        gpu,
        'matte',
        { imageBase64: image.toString('base64') },
        GPU_MATTE_WAIT_MS,
      );
      return result.bytes;
    } catch {
      return null;
    }
  }

  private async post(
    endpoint: SidecarEndpoint,
    path: string,
    body: Buffer,
    contentType: string,
  ): Promise<Record<string, unknown>> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${endpoint.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': contentType,
          ...(endpoint.token
            ? { Authorization: `Bearer ${endpoint.token}` }
            : {}),
        },
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(MATTE_TIMEOUT_MS),
      });
    } catch (error) {
      throw new MatteUnavailableError(unreachableMessage(endpoint, error));
    }
    const parsed = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    if (!response.ok)
      throw new MatteUnavailableError(
        `El motor de recorte falló: ${typeof parsed.error === 'string' ? parsed.error : response.status}`,
      );
    return parsed;
  }
}
