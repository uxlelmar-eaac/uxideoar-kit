'use client';

import { useCurrentUser } from '@/common/hooks/useCurrentUser';
import { getPanelsForRole } from './panelPermissions';
import type { PanelConfig } from './types';

interface UseAllowedPanelsResult {
  panels: PanelConfig[];
  loading: boolean;
  error: boolean;
  refetch: () => void;
}

/**
 * Paneles a los que el usuario actual tiene acceso, para navegación (la
 * sidebar los lista en el grupo Plataforma). Comparte la query de `/users/me`
 * con `PanelGuard` y con el sidebar: no dispara una petición adicional.
 */
export function useAllowedPanels(): UseAllowedPanelsResult {
  const { data, isPending, isError, refetch } = useCurrentUser();

  return {
    panels: data ? getPanelsForRole(data.role) : [],
    loading: isPending,
    error: isError,
    refetch: () => void refetch(),
  };
}
