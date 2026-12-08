/**
 * Traducción de excepciones desconocidas a campos HTTP.
 *
 * Sin dependencias de Nest a propósito (duck-typing para `HttpException`),
 * para que el mapeo sea unitariamente testeable y reutilizable.
 *
 * R-19: el detalle Prisma vive en `exception-mapping.prisma.ts` y la
 * detección JWT en `exception-mapping.auth.ts`; aquí queda el núcleo Http
 * más el orquestador `resolveHttpError`.
 */

import { isAuthError } from './exception-mapping.auth';
import type { ResolvedHttpError } from './exception-mapping.prisma';
import {
  getPrismaErrorName,
  isPrismaKnownRequestError,
  resolvePrismaClientError,
  resolvePrismaKnownRequestError,
} from './exception-mapping.prisma';

export type { ResolvedHttpError } from './exception-mapping.prisma';

/**
 * CONTRATO DE ERROR DE LA API (shape único y estable).
 *
 * Todos los endpoints devuelven exactamente esta forma ante cualquier error.
 * Los consumidores (frontend) pueden depender de estos campos:
 *
 * - `statusCode`: código HTTP (igual al status de la respuesta).
 * - `error`:      etiqueta estable y legible por máquina ('Conflict', 'Not Found'…).
 * - `message`:    mensaje para humanos, ya saneado (nunca detalles internos en producción).
 * - `requestId`:  id de correlación; el mismo valor va en la cabecera `x-request-id`.
 * - `timestamp`:  ISO-8601 del momento del error.
 * - `path`:       URL solicitada.
 * - `method`:     verbo HTTP (informativo).
 * - `details`:    información adicional NO garantizada (p. ej. lista de errores de
 *                 validación). Puede ser `null`. El frontend no debe depender de su forma.
 */
export interface ApiErrorResponse {
  statusCode: number;
  error: string;
  message: string;
  requestId: string;
  timestamp: string;
  path: string;
  method?: string;
  details?: unknown;
}

export type ResolveHttpErrorOptions = {
  nodeEnv: string | undefined;
};

const ERROR_LABELS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

function getHttpExceptionErrorLabel(status: number): string {
  return ERROR_LABELS[status] ?? 'HTTP Error';
}

function isDevelopment(nodeEnv: string | undefined): boolean {
  return nodeEnv === 'development' || nodeEnv === 'test';
}

// ---------------------------------------------------------------------------
// HttpException (Nest) — duck-typing
// ---------------------------------------------------------------------------

function isHttpExceptionLike(exception: unknown): exception is {
  getStatus: () => number;
  getResponse: () => string | Record<string, unknown>;
} {
  return (
    typeof exception === 'object' &&
    exception !== null &&
    'getStatus' in exception &&
    typeof exception.getStatus === 'function' &&
    'getResponse' in exception &&
    typeof (exception as { getResponse: unknown }).getResponse === 'function'
  );
}

function getHttpExceptionMessage(response: unknown): string {
  if (typeof response === 'string') return response;
  if (response && typeof response === 'object' && 'message' in response) {
    const message = (response as Record<string, unknown>).message;
    if (Array.isArray(message)) {
      return String(message[0]);
    }
    return String(message);
  }
  return 'Error HTTP';
}

// ---------------------------------------------------------------------------
// class-validator / ValidationError
// ---------------------------------------------------------------------------

function isValidationError(exception: unknown): boolean {
  return !!(
    exception &&
    typeof exception === 'object' &&
    'name' in exception &&
    (exception as Record<string, unknown>).name === 'ValidationError'
  );
}

// ---------------------------------------------------------------------------
// Entrada principal
// ---------------------------------------------------------------------------

export function resolveHttpError(
  exception: unknown,
  opts: ResolveHttpErrorOptions,
): ResolvedHttpError {
  const { nodeEnv } = opts;

  // 1) HttpException de Nest: ya trae status y mensaje intencionados.
  if (isHttpExceptionLike(exception)) {
    const status = exception.getStatus();
    const response = exception.getResponse() as Record<string, unknown>;

    return {
      statusCode: status,
      message: getHttpExceptionMessage(response),
      error: getHttpExceptionErrorLabel(status),
      details: response?.details ?? response?.message ?? null,
    };
  }

  // 2) Errores de JWT antes que el resto: son 401, no 500.
  if (isAuthError(exception)) {
    return {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Error de autenticación',
      details: null,
    };
  }

  // 3) Prisma con código conocido (P2002 → 409, P2025 → 404, …).
  if (isPrismaKnownRequestError(exception)) {
    return resolvePrismaKnownRequestError(exception);
  }

  // 4) Resto de errores del cliente Prisma (validación, conexión…).
  const prismaName = getPrismaErrorName(exception);
  if (prismaName) {
    return resolvePrismaClientError(prismaName);
  }

  // 5) ValidationError de class-validator lanzado fuera del ValidationPipe.
  if (isValidationError(exception)) {
    return {
      statusCode: 400,
      error: 'Bad Request',
      message: 'Error de validación',
      details: isDevelopment(nodeEnv) ? exception : null,
    };
  }

  // 6) Error genérico: el stack solo se expone fuera de producción.
  if (exception instanceof Error) {
    return {
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Error interno del servidor',
      details: isDevelopment(nodeEnv) ? exception.stack : null,
    };
  }

  return {
    statusCode: 500,
    error: 'Internal Server Error',
    message: 'Error desconocido',
    details: null,
  };
}
