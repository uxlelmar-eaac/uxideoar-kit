/**
 * Detección de errores de autenticación JWT.
 *
 * Extraído de `exception-mapping.ts` (R-19). Detecta por INSTANCIA (o por
 * `name` exacto como red de seguridad si `jsonwebtoken` está duplicado en el
 * árbol). Antes se hacía `message.includes('token')`, lo que convertía en 401
 * cualquier error de negocio cuyo mensaje mencionara "token" o "jwt".
 */

import {
  JsonWebTokenError,
  NotBeforeError,
  TokenExpiredError,
} from 'jsonwebtoken';

/** Nombres de error de `jsonwebtoken`, por si la instancia viene de otra copia del módulo. */
const JWT_ERROR_NAMES = new Set([
  'JsonWebTokenError',
  'TokenExpiredError',
  'NotBeforeError',
]);

export function isAuthError(exception: unknown): boolean {
  if (
    exception instanceof JsonWebTokenError ||
    exception instanceof TokenExpiredError ||
    exception instanceof NotBeforeError
  ) {
    return true;
  }

  if (!exception || typeof exception !== 'object') return false;
  const name = (exception as Record<string, unknown>).name;
  return typeof name === 'string' && JWT_ERROR_NAMES.has(name);
}
