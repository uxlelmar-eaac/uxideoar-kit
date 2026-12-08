import { httpClient } from '@/common/api/HttpClient';

/**
 * Tras un logout explícito, /login no debe auto-restaurar con un access JWT
 * que aún no haya caducado si el clear de cookies falló o llegó tarde.
 */
export const SKIP_SESSION_RESTORE_KEY = 'uxideoar:skip-session-restore';

export function markSkipSessionRestore(): void {
  try {
    sessionStorage.setItem(SKIP_SESSION_RESTORE_KEY, '1');
  } catch {
    // sessionStorage puede fallar en modo privado estricto: el clear de
    // cookies del backend sigue siendo la barrera principal.
  }
}

export function consumeSkipSessionRestore(): boolean {
  try {
    if (sessionStorage.getItem(SKIP_SESSION_RESTORE_KEY) !== '1') return false;
    sessionStorage.removeItem(SKIP_SESSION_RESTORE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** `POST /auth/logout` sin marcar skip ni reintentar refresh. */
async function postLogoutRequest(): Promise<void> {
  await httpClient.postPublic('/auth/logout');
}

/**
 * Cierre de sesión. `POST /auth/logout` revoca en BD el refresh token
 * presentado y limpia las cookies `access_token` y `refresh_token`.
 *
 * Usa `postPublic`: un `post` normal reintentaría `/auth/refresh` ante 401 y
 * podría reemitir cookies justo al intentar cerrar la sesión.
 *
 * Es OBLIGATORIO llamarlo antes de mandar al usuario a /login: navegar sin
 * llamarlo deja las cookies vivas y el refresh token sin revocar, así que
 * cualquiera con el navegador recupera la sesión.
 */
export async function postAuthLogout(): Promise<void> {
  markSkipSessionRestore();
  await postLogoutRequest();
}

/**
 * Cierra sesión de forma tolerante a fallos: si el backend no responde, las
 * cookies pueden quedar vivas, pero nunca se debe bloquear al usuario en la
 * app por eso. Devuelve `true` si el logout se confirmó en servidor.
 *
 * @param options.markSkip Si `false`, no escribe el flag de omitir restore
 *   (p. ej. /login ya consumió el flag y solo quiere limpiar cookies huérfanas).
 */
export async function logoutQuietly(
  options: { markSkip?: boolean } = {},
): Promise<boolean> {
  if (options.markSkip !== false) {
    markSkipSessionRestore();
  }
  try {
    await postLogoutRequest();
    return true;
  } catch {
    return false;
  }
}
