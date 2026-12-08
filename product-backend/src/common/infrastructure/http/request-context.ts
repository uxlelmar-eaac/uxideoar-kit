import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';

/**
 * Contexto por petición propagado con `AsyncLocalStorage`.
 *
 * Cualquier código ejecutado dentro del ciclo de vida de una petición HTTP
 * (servicios, repositorios, logger, filtro de excepciones) puede leer el
 * `requestId` sin necesidad de recibirlo por parámetro ni de volver a generarlo.
 */
export interface RequestContext {
  /** Identificador de correlación de la petición (cabecera `x-request-id`). */
  readonly requestId: string;
  /** Momento de entrada de la petición (ms epoch), útil para medir duración. */
  readonly startedAt: number;
}

/** Cabecera estándar de correlación aceptada y devuelta por la API. */
export const REQUEST_ID_HEADER = 'x-request-id';

/** Prefijo de los ids generados por el backend (los recibidos se respetan tal cual). */
const REQUEST_ID_PREFIX = 'req_';

/** Longitud máxima aceptada para un `x-request-id` entrante (evita cabeceras abusivas). */
const MAX_INBOUND_REQUEST_ID_LENGTH = 128;

/** Solo se aceptan ids "seguros" para no contaminar logs con saltos de línea o control chars. */
const SAFE_REQUEST_ID = /^[A-Za-z0-9_.:-]{1,128}$/;

const storage = new AsyncLocalStorage<RequestContext>();

/** Genera un nuevo identificador de correlación. */
export function generateRequestId(): string {
  return `${REQUEST_ID_PREFIX}${randomUUID()}`;
}

/**
 * Normaliza un `x-request-id` entrante. Devuelve `undefined` si no es válido,
 * para que el llamador genere uno nuevo.
 */
export function normalizeInboundRequestId(value: unknown): string | undefined {
  const raw: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_INBOUND_REQUEST_ID_LENGTH) {
    return undefined;
  }
  return SAFE_REQUEST_ID.test(trimmed) ? trimmed : undefined;
}

/** Ejecuta `fn` dentro de un nuevo contexto de petición. */
export function runWithRequestContext<T>(
  context: RequestContext,
  fn: () => T,
): T {
  return storage.run(context, fn);
}

/** Contexto activo, si la ejecución ocurre dentro de una petición HTTP. */
export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** `requestId` activo, o `undefined` fuera del ciclo de vida de una petición. */
export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
