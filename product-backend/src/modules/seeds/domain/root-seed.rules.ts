/* eslint-disable no-console -- El seed se ejecuta ANTES de que exista el
   contenedor de Nest (y por tanto el logger de Winston), y también como CLI
   independiente. console es aquí el único canal de salida disponible. */
/**
 * Reglas puras del seed del usuario ROOT. Sin Nest ni Prisma.
 */

/** Valor por defecto neutro del nombre visible del usuario ROOT. */
export const DEFAULT_ROOT_SEED_NAME = 'Root';

export function isValidRootSeedEmail(email: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

export function isStrongRootSeedPassword(password: string): boolean {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]).{8,}$/.test(
    password,
  );
}

/**
 * Lee una variable de entorno del seed aceptando el alias antiguo `SUR_*`
 * como fallback deprecado. El prefijo vigente es `SUR_SEED_*`
 * (SUR = Super User Root); `ROOT_SEED_*` ya no se lee.
 */
export function readRootSeedEnv(
  suffix: 'USERNAME' | 'EMAIL' | 'PASSWORD' | 'NAME',
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const current = env[`SUR_SEED_${suffix}`];
  if (current !== undefined && current !== '') return current;

  const deprecated = env[`SUR_${suffix}`];
  if (deprecated !== undefined && deprecated !== '') {
    console.warn(
      `[SEED] SUR_${suffix} está deprecada. Renómbrala a SUR_SEED_${suffix}.`,
    );
    return deprecated;
  }
  return undefined;
}
