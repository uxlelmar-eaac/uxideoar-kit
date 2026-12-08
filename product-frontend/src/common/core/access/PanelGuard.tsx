'use client';

import { ApiError } from '@/common/api/ApiError';
import AppRouteLoading from '@/common/app/AppRouteLoading';
import { useCurrentUser } from '@/common/hooks/useCurrentUser';
import { Button, EmptyState } from '@/common/ui';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { isKitLocalMode } from './kitLocalMode';
import { canAccessPanel, LOGIN_PATH, UNAUTHORIZED_PATH } from './panelPermissions';
import type { PanelId } from './types';

const SESSION_CHECK_COPY = {
  title: 'No pudimos confirmar tu sesión',
  busy: 'El servidor está recibiendo muchas solicitudes. Espera unos segundos y vuelve a intentarlo.',
  offline: 'No hubo respuesta del servidor. Revisa tu conexión y vuelve a intentarlo.',
  retry: 'Reintentar',
};

/** Only these mean «no session» or «no permission»; anything else is transient. */
const sessionRejectionStatus = (error: unknown): 401 | 403 | null => {
  if (!(error instanceof ApiError)) return null;
  return error.statusCode === 401 || error.statusCode === 403 ? error.statusCode : null;
};

interface PanelGuardProps {
  children: React.ReactNode;
  /** Panel que se protege. Era el ÚNICO parámetro que distinguía a los cuatro
   *  wrappers por panel que existían antes (admin/auditor/manager/root), ya
   *  eliminados: este guard es el único punto de control de acceso en cliente. */
  panelId: PanelId;
  redirectTo?: string;
  unauthorizedPath?: string;
}

/**
 * Guard genérico por panel.
 *
 * Verifica autenticación y permiso de rol usando el hook compartido
 * `useCurrentUser` (React Query): ya no abre su propia petición a `/users/me`,
 * así que un panel con sidebar + guard hace UNA sola llamada, no tres.
 *
 * Fail-closed: mientras no se confirme el permiso no se renderiza nada del
 * panel, y un rol desconocido nunca obtiene acceso (`normalizePanelRole`
 * devuelve `null` y `canAccessPanel` lo rechaza).
 */
export function PanelGuard({
  children,
  panelId,
  redirectTo = LOGIN_PATH,
  unauthorizedPath = UNAUTHORIZED_PATH,
}: PanelGuardProps) {
  const router = useRouter();
  const { data: user, isPending, isError, error, refetch, isFetching } = useCurrentUser();

  const allowed = user ? canAccessPanel(panelId, user.role) : false;
  const rejection = isError ? sessionRejectionStatus(error) : null;
  const isTransientError = isError && rejection === null && !user;

  useEffect(() => {
    if (isPending) return;

    if (isError && !user) {
      // Only 401/403 end the visit. A 429, a 5xx or a network blip used to
      // send a signed-in user to login; now the panel offers a retry instead.
      if (rejection === 401 && !isKitLocalMode()) router.replace(redirectTo);
      if (rejection === 403) router.replace(unauthorizedPath);
      return;
    }

    if (!allowed) router.replace(unauthorizedPath);
  }, [isPending, isError, user, rejection, allowed, router, redirectTo, unauthorizedPath]);

  if (isPending) return <AppRouteLoading />;
  if (isTransientError) {
    const isBusy = error instanceof ApiError && error.statusCode === 429;
    return (
      <EmptyState
        title={SESSION_CHECK_COPY.title}
        description={isBusy ? SESSION_CHECK_COPY.busy : SESSION_CHECK_COPY.offline}
        action={
          <Button variant="primary" loading={isFetching} onClick={() => void refetch()}>
            {SESSION_CHECK_COPY.retry}
          </Button>
        }
      />
    );
  }
  if (!allowed) return null;
  return <>{children}</>;
}
