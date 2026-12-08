import {
  imageModelFor,
  imageSizeParams,
  parseImageGeneration,
  type ImageOrientation,
  type ImageProviderId,
} from '../domain/image-generation';

export class ImageGenerationRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageGenerationRequestError';
  }
}

export interface ImageCredentials {
  readonly providerId: ImageProviderId;
  readonly apiKey: string;
  readonly baseUrl: string;
}

const TIMEOUT_MS = 60_000;

/** Calls an OpenAI-shaped images endpoint and returns PNG, JPEG or WebP bytes. */
export class ImageGenerationClient {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async generate(
    credentials: ImageCredentials,
    prompt: string,
    orientation: ImageOrientation = 'landscape',
  ): Promise<Buffer> {
    const response = await this.fetchImpl(`${credentials.baseUrl.replace(/\/$/, '')}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${credentials.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: imageModelFor(credentials.providerId),
        prompt,
        n: 1,
        response_format: 'b64_json',
        ...imageSizeParams(credentials.providerId, orientation),
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      throw new ImageGenerationRequestError('El proveedor de imágenes rechazó el pedido.');
    }
    const parsed = parseImageGeneration(body);
    if ('b64' in parsed) {
      return Buffer.from(parsed.b64, 'base64');
    }
    const downloaded = await this.fetchImpl(parsed.url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!downloaded.ok) {
      throw new ImageGenerationRequestError('No se pudo descargar la imagen generada.');
    }
    return Buffer.from(await downloaded.arrayBuffer());
  }
}
