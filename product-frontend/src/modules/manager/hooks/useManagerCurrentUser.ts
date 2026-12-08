'use client';

import { useCurrentUser, useInvalidateCurrentUser } from '@/common/hooks/useCurrentUser';

/**
 * Usuario actual del panel manager.
 *
 * Es un alias del hook compartido `useCurrentUser`: comparte `queryKey` con
 * `PanelGuard` y `useAllowedPanels`, así que montar guard + sidebar + perfil
 * dispara UNA petición a `/users/me`, no tres.
 */
export const useManagerCurrentUser = useCurrentUser;

export const useInvalidateManagerCurrentUser = useInvalidateCurrentUser;
