'use client';

import { describeApiError } from '@/common/api/ApiError';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { getUsers } from '../api/root-users.api';
import { rootQueryKeys } from '../model/root.query-keys';
import type { RootUser, RootUsersParams } from '../types/root.types';

/** Espera antes de consultar al backend mientras el usuario sigue tecleando. */
export const ROOT_USERS_SEARCH_DEBOUNCE_MS = 400;

interface UseRootUsersResult {
  users: RootUser[];
  loading: boolean;
  error: string | null;
  pagination: { page: number; totalPages: number; total: number };
  /** `true` mientras se espera al debounce o a una página nueva. */
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

/**
 * Listado de usuarios del panel ROOT.
 *
 * El debounce de `search` vive AQUÍ, no en el input: así la búsqueda deja de
 * lanzar una petición por pulsación de tecla independientemente de qué
 * componente la use (y sin tocar el formulario).
 */
export function useRootUsers(params: RootUsersParams = {}): UseRootUsersResult {
  const rawSearch = params.search ?? '';
  const [debouncedSearch, setDebouncedSearch] = useState(rawSearch);

  useEffect(() => {
    // Una búsqueda vacía (limpiar el campo) se aplica al instante: no hay
    // petición que ahorrar y el usuario espera ver la lista completa ya.
    if (rawSearch === '') {
      setDebouncedSearch('');
      return;
    }
    const timer = setTimeout(
      () => setDebouncedSearch(rawSearch),
      ROOT_USERS_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [rawSearch]);

  const effectiveParams: RootUsersParams = {
    ...params,
    search: debouncedSearch || undefined,
  };

  const query = useQuery({
    queryKey: rootQueryKeys.users(effectiveParams),
    queryFn: ({ signal }) => getUsers(effectiveParams, { signal }),
    // Al cambiar de página se mantiene la anterior en pantalla en lugar de
    // vaciar la tabla y mostrar el "Cargando..." de cuerpo entero.
    placeholderData: keepPreviousData,
  });

  return {
    users: query.data?.users ?? [],
    loading: query.isPending,
    error: query.isError ? describeApiError(query.error, 'Error al cargar usuarios') : null,
    pagination: {
      page: query.data?.pagination?.page ?? 1,
      totalPages: query.data?.pagination?.totalPages ?? 1,
      total: query.data?.pagination?.total ?? 0,
    },
    isFetching: query.isFetching || rawSearch !== debouncedSearch,
    refetch: () => query.refetch(),
  };
}
