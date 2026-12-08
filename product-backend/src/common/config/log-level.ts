/**
 * Niveles de log admitidos (subconjunto npm de winston que realmente usa la app).
 * Fuente única compartida por la validación de entorno y la factoría de winston.
 */
export const LOG_LEVELS = [
  'error',
  'warn',
  'info',
  'debug',
  'verbose',
] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

export const DEFAULT_LOG_LEVEL: LogLevel = 'info';

export function isLogLevel(value: unknown): value is LogLevel {
  return (
    typeof value === 'string' &&
    (LOG_LEVELS as readonly string[]).includes(value)
  );
}

/**
 * Nivel efectivo a partir de `LOG_LEVEL`. Si el valor no es válido se usa el
 * default en lugar de reventar: el logger debe poder arrancar siempre.
 * La validación estricta (que sí falla al arrancar) vive en `env.validation.ts`.
 */
export function resolveLogLevel(
  value: unknown = process.env.LOG_LEVEL,
): LogLevel {
  return isLogLevel(value) ? value : DEFAULT_LOG_LEVEL;
}
