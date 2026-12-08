import { vi } from 'vitest';

export const BASE = 'http://localhost:4005';

export type FetchCall = { url: string; init: RequestInit };

/** Respuesta mínima con la superficie que usa HttpClient. */
export function jsonResponse(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => JSON.parse(text || 'null') as unknown,
    text: async () => text,
  } as unknown as Response;
}

export const unauthorized = () =>
  jsonResponse(401, {
    statusCode: 401,
    error: 'Unauthorized',
    message: 'Token inválido',
    requestId: 'req_1',
  });

/** Doble de `fetch` que registra cada llamada y responde según un guion. */
export function installFetch(
  handler: (call: FetchCall, index: number) => Response | Promise<Response>,
) {
  const calls: FetchCall[] = [];
  const spy = vi.fn(async (url: string | URL, init: RequestInit = {}) => {
    const call = { url: String(url), init };
    const index = calls.length;
    calls.push(call);
    return await handler(call, index);
  });
  vi.stubGlobal('fetch', spy);
  return { calls, spy };
}

/**
 * Endpoint a call asked for, without the origin or the `/backend` proxy prefix.
 * The client now talks to its own origin, so the assertions keep expressing
 * "which endpoint" instead of "which host".
 */
export const pathOf = (call: FetchCall) =>
  call.url.replace(/^https?:\/\/[^/]+/, '').replace(/^\/backend/, '');

export const pathsOf = (calls: FetchCall[]) => calls.map(pathOf);

export const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  return { promise, resolve };
};
