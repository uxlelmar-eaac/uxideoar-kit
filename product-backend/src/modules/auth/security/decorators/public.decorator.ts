import { SetMetadata } from '@nestjs/common';

/** Clave de metadatos que marca una ruta como pública (sin JWT). */
export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marca un handler o controlador como público para el `APP_GUARD` global.
 * El guard global debe leer `IS_PUBLIC_KEY` con `Reflector.getAllAndOverride`
 * sobre `[handler, class]` y dejar pasar la petición sin autenticar.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Rutas públicas por prefijo. Escotilla para controladores que no pueden
 * decorarse desde este módulo (p. ej. `HealthController`, que vive en su propio
 * módulo y debe responder a los probes del orquestador sin sesión).
 * Se comparan sobre el path normalizado, sin query string.
 */
export const PUBLIC_PATH_PREFIXES: readonly string[] = ['/health'];

export function isPublicPath(path: string | undefined): boolean {
  if (!path) return false;
  const clean = path.split('?')[0].replace(/\/+$/, '') || '/';
  return PUBLIC_PATH_PREFIXES.some(
    prefix => clean === prefix || clean.startsWith(`${prefix}/`),
  );
}
