'use client';

import { shouldRetryRequest } from '@/common/api/ApiError';
import { httpClient } from '@/common/api/HttpClient';
import { LOGIN_PATH } from '@/common/core/access/panelPermissions';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Datos "frescos" durante 30 s. Con el `staleTime: 0` anterior, cualquier
 * remontaje de componente relanzaba la petición; ahora React Query es de
 * verdad la única caché de la app (el `HttpClient` ya no cachea nada).
 */
const DEFAULT_STALE_TIME_MS = 30_000;

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_STALE_TIME_MS,
        gcTime: 5 * 60_000,
        // Nunca reintentar 4xx: son deterministas y solo gastan cuota de rate
        // limit. Sí se reintentan errores de red y 5xx.
        retry: shouldRetryRequest,
        refetchOnWindowFocus: true,
        refetchOnReconnect: true,
        refetchOnMount: true,
      },
      mutations: {
        // Una mutación repetida puede duplicar efectos: nunca se reintenta sola.
        retry: false,
      },
    },
  });
}

/**
 * Provider de React Query. Además de la caché, es quien decide qué pasa cuando
 * la sesión muere: el `HttpClient` solo AVISA (`setUnauthorizedHandler`), la
 * redirección es responsabilidad de la UI.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    return httpClient.setUnauthorizedHandler(() => {
      // Si ya estamos en /login no hay nada que hacer (evita bucles).
      if (pathname?.startsWith(LOGIN_PATH)) return;
      // Los datos cacheados pertenecen a una sesión que ya no existe.
      client.clear();
      router.replace(LOGIN_PATH);
    });
  }, [client, router, pathname]);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
