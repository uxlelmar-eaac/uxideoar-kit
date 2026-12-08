/**
 * Contrato de error unificado de la API.
 *
 * El backend devuelve SIEMPRE esta forma ante cualquier error (ver el mapeo
 * de excepciones HTTP del backend):
 *
 * ```json
 * { statusCode, error, message, requestId, timestamp, path, method, details }
 * ```
 *
 * `error` es una etiqueta estable y legible por máquina ('Conflict',
 * 'Not Found'…): es el campo sobre el que se puede ramificar sin miedo.
 * `message` es texto para humanos y puede cambiar.
 */

/** Cabecera de correlación que devuelve toda respuesta del backend. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** Forma cruda del cuerpo de error tal y como llega por la red. */
export interface ApiErrorBody {
  statusCode?: number;
  error?: string;
  message?: string | string[];
  requestId?: string;
  timestamp?: string;
  path?: string;
  method?: string;
  details?: unknown;
}

/**
 * Error tipado de la API. Todo el código de la app debe consumir esto en vez
 * de hacer `errorData.message` a ciegas sobre un `unknown`.
 */
export class ApiError extends Error {
  /** Código HTTP de la respuesta. */
  readonly statusCode: number;
  /** Etiqueta estable del error ('Conflict', 'Too Many Requests'…). */
  readonly error: string;
  /** Id de correlación; el mismo valor viaja en la cabecera `x-request-id`. */
  readonly requestId: string | null;
  /** Información adicional NO garantizada (p. ej. errores de validación). */
  readonly details: unknown;
  /** Ruta solicitada, tal y como la reporta el backend. */
  readonly path: string | null;
  /** Segundos sugeridos de espera cuando el backend limita por tasa (429). */
  readonly retryAfterSeconds: number | null;

  constructor(init: {
    statusCode: number;
    error: string;
    message: string;
    requestId?: string | null;
    details?: unknown;
    path?: string | null;
    retryAfterSeconds?: number | null;
  }) {
    super(init.message);
    this.name = 'ApiError';
    this.statusCode = init.statusCode;
    this.error = init.error;
    this.requestId = init.requestId ?? null;
    this.details = init.details ?? null;
    this.path = init.path ?? null;
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }

  /** `true` si el fallo es atribuible al cliente (4xx). No debe reintentarse. */
  get isClientError(): boolean {
    return this.statusCode >= 400 && this.statusCode < 500;
  }

  /** `true` si el backend rechazó por límite de tasa. */
  get isRateLimited(): boolean {
    return this.statusCode === 429;
  }

  /** `true` si la sesión no es válida (token ausente, caducado o revocado). */
  get isUnauthorized(): boolean {
    return this.statusCode === 401;
  }

  /** `true` cuando no hubo respuesta HTTP (DNS, offline, CORS, timeout…). */
  get isNetworkError(): boolean {
    return this.statusCode === 0;
  }
}

/** Etiquetas por defecto cuando el backend no las envía (proxys, 502 de nginx…). */
const DEFAULT_ERROR_LABELS: Record<number, string> = {
  0: 'Network Error',
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  503: 'Service Unavailable',
};

/** Mensajes de usuario para los códigos que la UI debe explicar bien. */
const USER_MESSAGE_BY_STATUS: Record<number, string> = {
  0: 'No se pudo contactar con el servidor. Revisa tu conexión e inténtalo de nuevo.',
  401: 'Tu sesión ha caducado. Vuelve a iniciar sesión.',
  403: 'No tienes permisos para realizar esta acción.',
  404: 'El recurso solicitado no existe.',
  409: 'Ya existe un registro con esos datos (email o nombre de usuario duplicado).',
  429: 'Demasiadas peticiones. Espera unos minutos antes de volver a intentarlo.',
  500: 'El servidor falló o tardó demasiado en responder. Inténtalo de nuevo en un momento.',
  502: 'El modelo de IA no respondió bien. Inténtalo de nuevo o revisa tu conexión de IA.',
  504: 'El servidor tardó demasiado en responder. Inténtalo de nuevo en un momento.',
  503: 'El servicio no está disponible temporalmente. Inténtalo más tarde.',
};

function normalizeMessage(raw: string | string[] | undefined): string | null {
  if (Array.isArray(raw)) {
    const joined = raw.filter(Boolean).join('. ').trim();
    return joined || null;
  }
  if (typeof raw === 'string' && raw.trim()) return raw.trim();
  return null;
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const date = Date.parse(value);
  if (Number.isNaN(date)) return null;
  return Math.max(0, Math.round((date - Date.now()) / 1000));
}

/**
 * Construye un `ApiError` a partir de una respuesta HTTP fallida y su cuerpo.
 * Nunca lanza: si el cuerpo no cumple el contrato, rellena con valores seguros.
 */
export function apiErrorFromResponse(
  response: Response,
  body: unknown,
): ApiError {
  const parsed: ApiErrorBody =
    typeof body === 'object' && body !== null ? (body as ApiErrorBody) : {};

  const statusCode =
    typeof parsed.statusCode === 'number' ? parsed.statusCode : response.status;

  const message =
    normalizeMessage(parsed.message) ??
    USER_MESSAGE_BY_STATUS[statusCode] ??
    `Error ${statusCode}`;

  return new ApiError({
    statusCode,
    error:
      typeof parsed.error === 'string' && parsed.error
        ? parsed.error
        : (DEFAULT_ERROR_LABELS[statusCode] ?? 'Error'),
    message,
    requestId:
      (typeof parsed.requestId === 'string' && parsed.requestId) ||
      response.headers.get(REQUEST_ID_HEADER),
    details: parsed.details,
    path: typeof parsed.path === 'string' ? parsed.path : null,
    retryAfterSeconds:
      statusCode === 429 ? parseRetryAfter(response.headers.get('retry-after')) : null,
  });
}

/** Error sin respuesta HTTP (offline, DNS, CORS, timeout de cliente). */
export function apiNetworkError(message: string): ApiError {
  return new ApiError({
    statusCode: 0,
    error: 'Network Error',
    message,
    requestId: null,
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** `true` si el error es una cancelación (React Query no debe reintentarlo). */
export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

/** Mensaje para humanos a partir de cualquier valor lanzado. */
export function getErrorMessage(
  error: unknown,
  fallback = 'Ha ocurrido un error inesperado.',
): string {
  if (isApiError(error)) return error.message;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

/** `requestId` asociado al error, para correlacionar con los logs del backend. */
export function getErrorRequestId(error: unknown): string | null {
  return isApiError(error) ? error.requestId : null;
}

/**
 * Texto completo para un estado de error de la UI: mensaje + id de correlación.
 * El `requestId` es lo que permite localizar la petición exacta en los logs.
 */
export function describeApiError(error: unknown, fallback?: string): string {
  const message = getErrorMessage(error, fallback);
  if (isApiError(error) && error.isRateLimited && error.retryAfterSeconds != null) {
    const requestId = error.requestId ? ` (ref. ${error.requestId})` : '';
    return `${message} Puedes reintentar en ${error.retryAfterSeconds} s.${requestId}`;
  }
  const requestId = getErrorRequestId(error);
  return requestId ? `${message} (ref. ${requestId})` : message;
}

/**
 * Política de reintento compartida por React Query: nunca reintentar un 4xx
 * (es determinista y solo gasta cuota de rate limit); sí errores de red y 5xx.
 */
export function shouldRetryRequest(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  if (isAbortError(error)) return false;
  if (isApiError(error) && error.isClientError) return false;
  return true;
}
