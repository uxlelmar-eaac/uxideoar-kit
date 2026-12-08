/**
 * Transporte HTTP fino sobre `fetch`.
 *
 * Responsabilidades (y SOLO estas):
 *  - construir la petición (URL, cabeceras, credenciales, timeout);
 *  - convertir cualquier fallo en un `ApiError` tipado con el shape unificado
 *    del backend, incluyendo el `requestId` de correlación;
 *  - renovar la sesión ante un 401 usando UN único mutex compartido;
 *  - propagar la cancelación (`AbortError`) tal cual.
 *
 * Lo que esta capa NO hace (a propósito):
 *  - NO cachea: la caché es responsabilidad de React Query. Una caché propia
 *    con TTL hacía que `invalidateQueries`/`refetch` no invalidaran nada.
 *  - NO deduplica peticiones: React Query ya deduplica por `queryKey`, y
 *    deduplicar aquí rompía el `AbortSignal` del segundo llamante.
 *  - NO redirige: `window.location.href = '/login'` desde el transporte es un
 *    efecto de UI. Se expone `setUnauthorizedHandler` y lo registra el provider.
 */

import { config } from '../config/environment';
import {
  ApiError,
  REQUEST_ID_HEADER,
  apiErrorFromResponse,
  apiNetworkError,
  isAbortError,
} from './ApiError';

export type HttpRequestOptions = {
  signal?: AbortSignal;
  /** Overrides the default ceiling for calls known to be slow (AI drafts). */
  timeoutMs?: number;
};

/** Alias histórico; se mantiene para no romper firmas de las apis de módulo. */
export type HttpGetOptions = HttpRequestOptions;

export interface IHttpClient {
  get<T>(endpoint: string, options?: HttpRequestOptions): Promise<T>;
  post<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T>;
  /** POST sin reintento de refresh ante 401 (login, registro, verificación…). */
  postPublic<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T>;
  put<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T>;
  delete<T>(endpoint: string, options?: HttpRequestOptions): Promise<T>;
  deleteWithBody<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T>;
  patch<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T>;
  upload<T>(endpoint: string, formData: FormData, options?: HttpRequestOptions): Promise<T>;
}

/** Se invoca cuando la sesión es irrecuperable (401 tras intentar refrescar). */
export type UnauthorizedHandler = () => void;

const REQUEST_TIMEOUT_MS = 30_000;
const REFRESH_ENDPOINT = '/auth/refresh';
/** Tras un refresh fallido no se vuelve a intentar durante este tiempo. */
const REFRESH_FAILURE_COOLDOWN_MS = 5_000;

interface InternalRequestOptions extends HttpRequestOptions {
  method: string;
  body?: BodyInit;
  isFormData?: boolean;
  /** `false` desactiva el reintento con refresh (endpoints públicos y el propio refresh). */
  withRefresh?: boolean;
}

export class HttpClient implements IHttpClient {
  private readonly baseURL: string;

  /**
   * ÚNICO mutex de refresco. El backend ROTA el refresh token, así que dos
   * `POST /auth/refresh` concurrentes se invalidan mutuamente y tiran la sesión.
   * Todos los llamantes comparten esta promesa.
   */
  private refreshPromise: Promise<boolean> | null = null;
  private lastRefreshFailureAt = 0;

  private unauthorizedHandler: UnauthorizedHandler | null = null;

  constructor() {
    // Empty means same-origin: in the browser the API is reached through this
    // very origin (Next rewrites `/auth/*` and `/backend/*`), which removes
    // CORS and lets the session cookie travel with XHR and `<video>` alike.
    // On the server there is no origin to piggyback on, so keep it absolute.
    this.baseURL = typeof window === 'undefined' ? config.BACKEND_URL : '';
  }

  /**
   * Registra quién decide qué hacer cuando la sesión muere. Lo llama el
   * provider de React (ver `common/providers/QueryProvider.tsx`).
   * Devuelve una función para desregistrarlo.
   */
  setUnauthorizedHandler(handler: UnauthorizedHandler | null): () => void {
    this.unauthorizedHandler = handler;
    return () => {
      if (this.unauthorizedHandler === handler) this.unauthorizedHandler = null;
    };
  }

  /**
   * Renueva la sesión. Si ya hay un refresco en vuelo, se engancha a él en
   * lugar de lanzar otro (la rotación del token no admite concurrencia).
   */
  async refreshSession(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;

    if (Date.now() - this.lastRefreshFailureAt < REFRESH_FAILURE_COOLDOWN_MS) {
      return false;
    }

    this.refreshPromise = (async () => {
      try {
        await this.request<unknown>(REFRESH_ENDPOINT, {
          method: 'POST',
          withRefresh: false,
        });
        return true;
      } catch {
        this.lastRefreshFailureAt = Date.now();
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  /**
   * Rechaza URLs mal formadas y, en producción, las que apuntan a una IP
   * literal (el backend siempre se publica bajo un dominio con TLS).
   */
  private validateURL(url: string): void {
    let hostname: string;
    try {
      hostname = new URL(url).hostname;
    } catch {
      throw apiNetworkError(`URL de backend inválida: ${url}`);
    }

    const isLiteralIPv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
    if (process.env.NODE_ENV === 'production' && isLiteralIPv4) {
      throw apiNetworkError(
        'Acceso bloqueado: no se permiten conexiones a IPs directas en producción.',
      );
    }
  }

  /**
   * Absolute URL for a call. Same-origin in the browser: `/auth/*` is proxied
   * as is (so the refresh cookie keeps its `/auth` scope) and everything else
   * goes under `/backend`. Server-side keeps the configured backend URL.
   */
  private resolveUrl(endpoint: string): string {
    if (this.baseURL) {
      return `${this.baseURL}${endpoint}`;
    }
    const path = endpoint.startsWith('/auth/') ? endpoint : `/backend${endpoint}`;
    return `${window.location.origin}${path}`;
  }

  /** Ejecuta la petición y normaliza el resultado y los errores. */
  private async request<T>(
    endpoint: string,
    options: InternalRequestOptions,
  ): Promise<T> {
    const url = this.resolveUrl(endpoint);
    this.validateURL(url);

    const controller = new AbortController();
    const externalSignal = options.signal;
    const onExternalAbort = () => controller.abort();

    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);

    if (externalSignal) {
      if (externalSignal.aborted) controller.abort();
      else externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method,
        body: options.body,
        headers: {
          ...(options.isFormData ? {} : { 'Content-Type': 'application/json' }),
          Accept: 'application/json',
        },
        credentials: 'include',
        signal: controller.signal,
      });
    } catch (error) {
      // La cancelación NO es un error de red: se relanza tal cual para que
      // React Query la reconozca y no la reintente.
      if (isAbortError(error)) {
        if (externalSignal?.aborted) throw error;
        if (timedOut) {
          throw apiNetworkError('Tiempo de espera agotado: la petición tardó demasiado.');
        }
        throw error;
      }
      throw apiNetworkError(
        'No se pudo contactar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
      );
    } finally {
      // Estas dos líneas faltaban en la rama de error: fugaban un timer y un
      // listener por cada petición que rechazaba.
      clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }

    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      throw apiErrorFromResponse(response, body);
    }

    if (response.status === 204) return null as T;

    const text = await response.text();
    if (!text) return null as T;

    try {
      return JSON.parse(text) as T;
    } catch {
      throw new ApiError({
        statusCode: response.status,
        error: 'Invalid Response',
        message: 'La respuesta del servidor no es JSON válido.',
        requestId: response.headers.get(REQUEST_ID_HEADER),
      });
    }
  }

  /**
   * Ejecuta la petición y, si el backend responde 401, intenta UN refresco
   * (compartido) y reintenta UNA vez. Si no hay sesión recuperable, avisa al
   * handler registrado por la UI y propaga el error.
   */
  private async requestWithRefresh<T>(
    endpoint: string,
    options: InternalRequestOptions,
  ): Promise<T> {
    try {
      return await this.request<T>(endpoint, options);
    } catch (error) {
      if (options.withRefresh === false) throw error;
      if (!(error instanceof ApiError) || !error.isUnauthorized) throw error;

      const refreshed = await this.refreshSession();
      if (!refreshed) {
        this.unauthorizedHandler?.();
        throw error;
      }

      try {
        return await this.request<T>(endpoint, options);
      } catch (retryError) {
        if (retryError instanceof ApiError && retryError.isUnauthorized) {
          this.unauthorizedHandler?.();
        }
        throw retryError;
      }
    }
  }

  private jsonBody(data: unknown): BodyInit | undefined {
    return data === undefined ? undefined : JSON.stringify(data);
  }

  get<T>(endpoint: string, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, { method: 'GET', signal: options?.signal });
  }

  post<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, {
      method: 'POST',
      body: this.jsonBody(data ?? {}),
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });
  }

  postPublic<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: this.jsonBody(data ?? {}),
      signal: options?.signal,
      withRefresh: false,
    });
  }

  put<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, {
      method: 'PUT',
      body: this.jsonBody(data ?? {}),
      signal: options?.signal,
    });
  }

  delete<T>(endpoint: string, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, { method: 'DELETE', signal: options?.signal });
  }

  deleteWithBody<T>(
    endpoint: string,
    data?: unknown,
    options?: HttpRequestOptions,
  ): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, {
      method: 'DELETE',
      body: this.jsonBody(data),
      signal: options?.signal,
    });
  }

  patch<T>(endpoint: string, data?: unknown, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, {
      method: 'PATCH',
      body: this.jsonBody(data ?? {}),
      signal: options?.signal,
    });
  }

  upload<T>(endpoint: string, formData: FormData, options?: HttpRequestOptions): Promise<T> {
    return this.requestWithRefresh<T>(endpoint, {
      method: 'POST',
      body: formData,
      isFormData: true,
      signal: options?.signal,
    });
  }
}

/** Instancia compartida por toda la app (un único mutex de refresh). */
export const httpClient = new HttpClient();
