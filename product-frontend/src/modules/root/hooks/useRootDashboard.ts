'use client';

import { useQuery } from '@tanstack/react-query';
import { getDashboard } from '../api/root-stats.api';
import { rootQueryKeys } from '../model/root.query-keys';
import { mapRootDashboardStats } from '../reception/map-root-dashboard.mapper';
import type { RootDashboardStats } from '../types/root.types';

interface UseRootDashboardResult {
  stats: RootDashboardStats | null;
  loading: boolean;
  error: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * `GET /root/dashboard`.
 *
 * Antes este hook reimplementaba a mano `refetchOnWindowFocus` (listeners de
 * `focus` y `visibilitychange`) y usaba `window` como bus de eventos con un
 * `CustomEvent`. Ahora todo eso son opciones nativas de React Query, y la
 * invalidación tras mutar usuarios la hace `useRootUserMutations` invalidando
 * el prefijo `rootQueryKeys.all`.
 */
export function useRootDashboard(): UseRootDashboardResult {
  const query = useQuery({
    queryKey: rootQueryKeys.dashboard(),
    queryFn: async ({ signal }) => mapRootDashboardStats(await getDashboard({ signal })),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    // Métrica de cabecera: se considera fresca poco tiempo para que volver a
    // la pestaña muestre un número actualizado.
    staleTime: 15_000,
  });

  return {
    stats: query.data ?? null,
    loading: query.isPending,
    error: query.isError,
    refetch: () => query.refetch(),
  };
}
