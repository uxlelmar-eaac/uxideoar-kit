import {
  AvatarRouteError,
  failureKindFromStatus,
  type AvatarRouteId,
} from '../domain/avatar-image-route';

export const AVATAR_ROUTE_TIMEOUT_MS = 180_000;

export interface ProviderCredentials {
  readonly apiKey: string;
  readonly baseUrl: string;
}

const short = (text: string): string => text.replace(/\s+/g, ' ').slice(0, 240);

/** POSTs JSON and returns the parsed body, turning any failure into an `AvatarRouteError`. */
export const postProviderJson = async (
  fetchImpl: typeof fetch,
  routeId: AvatarRouteId,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<Record<string, unknown>> => {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(AVATAR_ROUTE_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AvatarRouteError(
      routeId,
      'unavailable',
      error instanceof Error ? error.message : 'sin respuesta',
    );
  }
  const text = await response.text();
  if (!response.ok) {
    throw new AvatarRouteError(
      routeId,
      failureKindFromStatus(response.status, text),
      `HTTP ${response.status}: ${short(text)}`,
    );
  }
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new AvatarRouteError(routeId, 'error', 'Respuesta no es JSON.');
  }
};

export const dataUrl = (bytes: Buffer): string => {
  const isPng = bytes.subarray(0, 4).toString('hex') === '89504e47';
  return `data:${isPng ? 'image/png' : 'image/jpeg'};base64,${bytes.toString('base64')}`;
};

export const mimeOf = (bytes: Buffer): string =>
  bytes.subarray(0, 4).toString('hex') === '89504e47'
    ? 'image/png'
    : 'image/jpeg';

/** Reads `data[0].b64_json` (OpenAI and xAI images shape), or downloads an https `url`. */
export const firstImageOf = async (
  fetchImpl: typeof fetch,
  routeId: AvatarRouteId,
  body: Record<string, unknown>,
): Promise<Buffer> => {
  const first = (
    body.data as Array<{ b64_json?: string; url?: string }> | undefined
  )?.[0];
  if (first?.b64_json) return Buffer.from(first.b64_json, 'base64');
  if (first?.url?.startsWith('https://')) {
    const downloaded = await fetchImpl(first.url, {
      signal: AbortSignal.timeout(AVATAR_ROUTE_TIMEOUT_MS),
    });
    if (downloaded.ok) return Buffer.from(await downloaded.arrayBuffer());
  }
  throw new AvatarRouteError(
    routeId,
    'invalid',
    'El proveedor no devolvió una imagen.',
  );
};
