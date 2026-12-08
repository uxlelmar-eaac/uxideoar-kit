/**
 * Configuración JWT. Los secretos NO tienen valor por defecto: si faltan, la
 * aplicación falla de forma ruidosa en el arranque en vez de firmar tokens con
 * un secreto público conocido.
 *
 * La resolución es perezosa a propósito: este módulo se importa antes de que
 * `ConfigModule.forRoot()` vuelque el `.env` sobre `process.env`, así que leer
 * los secretos en el ámbito del módulo daría siempre `undefined`. Los getters
 * se invocan durante la construcción del contenedor (arranque) o al firmar.
 */

import type { StringValue } from 'ms';

/** Algoritmo único admitido al firmar y verificar (evita confusión de algoritmos / `alg: none`). */
export const JWT_ALGORITHM = 'HS256' as const;

export const DEFAULT_JWT_EXPIRATION: StringValue = '3600s';
export const DEFAULT_JWT_REFRESH_EXPIRATION: StringValue = '7d';
export const JWT_REFRESH_REMEMBER_ME_EXPIRATION: StringValue = '30d';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(
      `[config] Falta la variable de entorno obligatoria ${name}. ` +
        'La aplicación no puede firmar ni verificar tokens sin ella.',
    );
  }
  return value;
}

export function getJwtSecret(): string {
  return requireEnv('JWT_SECRET');
}

export function getJwtRefreshSecret(): string {
  return requireEnv('JWT_REFRESH_SECRET');
}

export function getJwtExpiration(): StringValue {
  return (process.env.JWT_EXPIRATION || DEFAULT_JWT_EXPIRATION) as StringValue;
}

export function getJwtRefreshExpiration(): StringValue {
  return (process.env.JWT_REFRESH_EXPIRATION ||
    DEFAULT_JWT_REFRESH_EXPIRATION) as StringValue;
}

/** Falla en el arranque si algún secreto obligatorio no está configurado. */
export function assertJwtSecretsConfigured(): void {
  getJwtSecret();
  getJwtRefreshSecret();
}

/**
 * Convierte una expiración estilo JWT (`3600s`, `15m`, `2h`, `7d`) a milisegundos.
 * Sirve para alinear el `maxAge` de las cookies con la vida real del token.
 */
export function expirationToMs(expiration: string): number {
  const match = expiration.trim().match(/^(\d+)([smhd])?$/);
  if (!match) {
    throw new Error(
      `[config] Formato de expiración JWT inválido: ${expiration}`,
    );
  }
  const value = parseInt(match[1], 10);
  switch (match[2]) {
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    case 's':
    default:
      return value * 1000;
  }
}

/**
 * `maxAge` (ms) de la cookie `access_token`.
 *
 * Coincide con la vida del refresh (7d / 30d con rememberMe), no con la del JWT
 * de access: el JWT sigue caducando en `JWT_EXPIRATION`, pero la cookie debe
 * sobrevivir para que el front pueda detectar sesión recuperable y renovar vía
 * `/auth/refresh` tras idle/navegación. Sin esto el navegador borra la cookie
 * al caducar el access y el middleware manda a /login aunque el refresh viva.
 */
export function accessTokenCookieMaxAgeMs(rememberMe = false): number {
  return refreshTokenCookieMaxAgeMs(rememberMe);
}

/** `maxAge` (ms) que debe llevar la cookie del refresh token. */
export function refreshTokenCookieMaxAgeMs(rememberMe = false): number {
  return expirationToMs(
    rememberMe ? JWT_REFRESH_REMEMBER_ME_EXPIRATION : getJwtRefreshExpiration(),
  );
}
