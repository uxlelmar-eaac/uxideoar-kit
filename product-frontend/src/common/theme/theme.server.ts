import 'server-only';
import { cookies } from 'next/headers';
import { config } from '@/common/config/environment';
import { ACCESS_TOKEN_COOKIE } from '@/common/core/access/accessTokenCookie';
import { sanitizeOverrides, type ThemeOverrides } from './primitives';

/**
 * Resuelve el tema del usuario EN EL SERVIDOR, durante el render.
 *
 * Antes esto se hacía en el cliente dentro de un useEffect del ThemeProvider,
 * así que en cada carga se veía la paleta por defecto 100-400 ms antes de la
 * del usuario (FOUC). Ahora los overrides viajan ya en el HTML inicial.
 *
 * Además NO se consulta el backend cuando no hay cookie de sesión: en las
 * rutas públicas (/login, /unauthorized…) el visitante es anónimo y la
 * petición solo generaba un 401 por visita.
 */
export async function resolveUserTheme(): Promise<ThemeOverrides> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return {};

  try {
    const res = await fetch(`${config.BACKEND_URL}/theme/me`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Reenvía la cookie de sesión: en el servidor no hay `credentials`.
        Cookie: cookieStore.toString(),
      },
      // El tema es por usuario: nunca debe cachearse entre peticiones.
      cache: 'no-store',
    });
    if (!res.ok) return {};
    const data = (await res.json()) as { overrides?: unknown } | null;
    return sanitizeOverrides(data?.overrides);
  } catch {
    // Backend caído o sesión inválida: se usan los defaults de globals.css.
    // El tema es cosmético y jamás debe romper el render de la app.
    return {};
  }
}
