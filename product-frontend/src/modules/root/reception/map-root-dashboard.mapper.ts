import { ApiError } from '@/common/api/ApiError';
import type { RootDashboardResponse, RootDashboardStats } from '../types/root.types';

/**
 * DTO de `GET /root/dashboard` → métricas de vista.
 *
 * Antes era `return res.stats`, un cast implícito: si el backend cambiaba la
 * forma, `stats.users` llegaba como `undefined` y la tarjeta pintaba "NaN" o
 * vacío sin que nada fallara. Ahora se valida y se adapta de verdad.
 */
export function mapRootDashboardStats(res: RootDashboardResponse): RootDashboardStats {
  const stats: unknown = (res as { stats?: unknown } | null | undefined)?.stats;

  if (typeof stats !== 'object' || stats === null) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /root/dashboard no trae el bloque `stats`.',
    });
  }

  const users = Number((stats as { users?: unknown }).users);
  if (!Number.isFinite(users)) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /root/dashboard no trae un contador de usuarios válido.',
    });
  }

  return { users };
}
