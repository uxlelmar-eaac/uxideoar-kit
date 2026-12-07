import { ApiError } from './ApiError';

/**
 * Cliente HTTP del panel hacia la API local del Kit. SIEMPRE pasa por el BFF
 * de `/api/kit/*` (mismo origen): el token `X-Kit-Token` lo añade el servidor
 * de Next, así que el navegador jamás lo conoce.
 */

interface RequestOptions {
  readonly method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  readonly body?: unknown;
}

export class HttpClient {
  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const response = await fetch(`/api/kit${path}`, {
      method: options.method ?? 'GET',
      headers:
        options.body !== undefined
          ? { 'Content-Type': 'application/json' }
          : undefined,
      body:
        options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
    });

    const text = await response.text();
    const payload = text ? (safeJson(text) as Record<string, unknown>) : {};

    if (!response.ok) {
      const message =
        typeof payload?.error === 'string'
          ? payload.error
          : `La API del Kit respondió ${response.status}.`;
      throw new ApiError(message, response.status);
    }
    return payload as T;
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>(path, { method: 'POST', body });
  }

  patch<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>(path, { method: 'PATCH', body });
  }
}

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
};

/** Cliente único del panel (los módulos lo importan directo). */
export const httpClient = new HttpClient();
