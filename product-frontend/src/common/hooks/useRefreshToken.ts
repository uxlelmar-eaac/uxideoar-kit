'use client';

import { httpClient } from '@/common/api/HttpClient';
import { useCallback } from 'react';

/**
 * Refresco de sesión vía `POST /auth/refresh` (cookies httpOnly).
 *
 * NO implementa su propio mutex: delega en `httpClient.refreshSession()`, que
 * es el ÚNICO punto de refresco de la app. Tener dos mecanismos (este hook por
 * un lado y el reintento interno del transporte por otro) provocaba dos
 * `POST /auth/refresh` concurrentes; como el backend ROTA el refresh token,
 * el segundo invalidaba al primero y tiraba la sesión.
 */
export const useRefreshToken = () => {
  const refreshToken = useCallback(
    (): Promise<boolean> => httpClient.refreshSession(),
    [],
  );

  return { refreshToken };
};
