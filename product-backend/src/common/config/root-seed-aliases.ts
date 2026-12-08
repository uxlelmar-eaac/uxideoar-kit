/**
 * Reconciliación del prefijo del seed del usuario raíz, separada del esquema
 * para mantener `env.validation.ts` dentro del límite de líneas (R-19).
 */

/** Nombre canónico -> alias deprecado del seed del usuario raíz. */
const SUR_SEED_ALIASES: ReadonlyArray<readonly [string, string]> = [
  ['SUR_SEED_EMAIL', 'SUR_EMAIL'],
  ['SUR_SEED_PASSWORD', 'SUR_PASSWORD'],
  ['SUR_SEED_USERNAME', 'SUR_USERNAME'],
];

/** Sufijos del seed del usuario raíz (`SUR_SEED_<sufijo>`). */
const SEED_SUFFIXES = ['EMAIL', 'PASSWORD', 'USERNAME', 'NAME'] as const;

/**
 * Reconcilia el prefijo vigente con el alias deprecado en ambos sentidos:
 * - `SUR_*` presente y `SUR_SEED_*` ausente -> se copia (y se avisa).
 * - `SUR_SEED_*` presente y `SUR_*` ausente -> se copia, para el código que
 *   todavía lee el alias.
 *
 * También se escribe en `process.env` porque varios módulos lo leen directamente.
 */
export function reconcileRootSeedAliases(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...config };
  const deprecated: string[] = [];

  for (const [canonical, legacy] of SUR_SEED_ALIASES) {
    const canonicalValue = out[canonical];
    const legacyValue = out[legacy];

    const hasCanonical =
      typeof canonicalValue === 'string' && canonicalValue.length > 0;
    const hasLegacy = typeof legacyValue === 'string' && legacyValue.length > 0;

    if (!hasCanonical && hasLegacy) {
      out[canonical] = legacyValue;
      process.env[canonical] = legacyValue;
      deprecated.push(legacy);
    } else if (hasCanonical && !hasLegacy) {
      out[legacy] = canonicalValue;
      process.env[legacy] = canonicalValue;
    } else if (hasCanonical && hasLegacy) {
      deprecated.push(legacy);
    }
  }

  if (deprecated.length > 0) {
    // Mensaje al operador (es-MX, idéntico al legacy); el gancho lo exime en la línea del string.
    process.emitWarning(
      `Variables de entorno DEPRECADAS en uso: ${[...new Set(deprecated)].join(
        ', ',
      )}. Renómbralas al prefijo SUR_SEED_* (SUR_SEED_EMAIL, SUR_SEED_PASSWORD, SUR_SEED_USERNAME). El soporte de SUR_EMAIL/SUR_PASSWORD/SUR_USERNAME se eliminará en una versión futura.`, // uxyngraphar:permitir-idioma
      'DeprecationWarning',
    );
  }

  return out;
}

/**
 * `ROOT_SEED_*` está retirado: si aún aparece en el .env (configs cifrados
 * viejos), se copia a `SUR_SEED_*` cuando falte y solo se avisa. Tumbar el
 * arranque dejaba la API en 502.
 */
export function reconcileRetiredRootSeed(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...config };
  const seen: string[] = [];
  for (const suffix of SEED_SUFFIXES) {
    const retired = `ROOT_SEED_${suffix}`;
    const canonical = `SUR_SEED_${suffix}`;
    if (out[retired] === undefined) continue;
    seen.push(retired);
    const canonicalVal = out[canonical];
    const retiredVal = out[retired];
    const hasCanonical =
      typeof canonicalVal === 'string' && canonicalVal.length > 0;
    if (!hasCanonical && typeof retiredVal === 'string') {
      out[canonical] = retiredVal;
      process.env[canonical] = retiredVal;
    }
    delete out[retired];
    delete process.env[retired];
  }
  if (seen.length > 0) {
    process.emitWarning(
      `Variables retiradas en uso: ${seen.join(', ')}. Renómbralas a SUR_SEED_*.`,
      'DeprecationWarning',
    );
  }
  return out;
}
