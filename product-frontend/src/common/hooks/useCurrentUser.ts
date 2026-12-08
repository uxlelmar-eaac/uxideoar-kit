'use client';

import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { shouldRetryRequest } from '@/common/api/ApiError';
import { getCurrentUser, type CurrentUser } from '@/common/api/current-user.api';
import {
  CURRENT_USER_QUERY_KEY,
  sessionQueryKeys,
} from '@/common/api/session.query-keys';

export { CURRENT_USER_QUERY_KEY, sessionQueryKeys };

/**
 * Única fuente de verdad del usuario autenticado.
 *
 * Sustituye a las cuatro rutas que existían antes hacia `/users/me`
 * (`PanelGuard`, `useAllowedPanels`, `useManagerCurrentUser` y `users-me.api`):
 * una sola `queryKey` ⇒ una sola petición aunque haya varios consumidores en
 * pantalla, y una sola invalidación tras mutar el perfil.
 */
export function useCurrentUser(): UseQueryResult<CurrentUser, unknown> {
  return useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: ({ signal }) => getCurrentUser({ signal }),
    // La sesión no cambia sola: no tiene sentido refrescarla al volver a la
    // pestaña, y un 401 aquí ya lo gestiona el handler global del transporte.
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: shouldRetryRequest,
  });
}

/** Invalida la sesión cacheada (tras editar el perfil, verificar email, etc.). */
export function useInvalidateCurrentUser(): () => Promise<void> {
  const queryClient = useQueryClient();
  return async () => {
    await queryClient.invalidateQueries({ queryKey: CURRENT_USER_QUERY_KEY });
  };
}
