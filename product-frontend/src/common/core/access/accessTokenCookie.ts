/**
 * Lectura del JWT de `access_token` en Edge (middleware) y Server Components.
 * Sin verificar firma: solo UX/enrutado; la auth real la impone el backend.
 */

export const ACCESS_TOKEN_COOKIE = 'access_token';

/** Margen para no rechazar tokens que expiran "ahora mismo" por desfase de reloj. */
export const CLOCK_SKEW_SECONDS = 30;

export type AccessJwtPayload = { role?: unknown; exp?: unknown };

/** Decodifica el payload del JWT SIN verificar la firma. */
export function decodeAccessJwtPayload(token: string): AccessJwtPayload | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const parsed: unknown = JSON.parse(atob(padded));
    if (typeof parsed !== 'object' || parsed === null) return null;
    return parsed as AccessJwtPayload;
  } catch {
    return null;
  }
}

/**
 * `true` si el token ya caducó según su propio `exp`.
 * Un access caducado aún puede indicar sesión recuperable vía refresh.
 */
export function isAccessJwtExpired(payload: AccessJwtPayload): boolean {
  const exp = payload.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp)) {
    return true;
  }
  const nowSeconds = Math.floor(Date.now() / 1000);
  return exp + CLOCK_SKEW_SECONDS <= nowSeconds;
}
