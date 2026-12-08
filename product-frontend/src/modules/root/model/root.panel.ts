import type { PanelId } from '@/common/core/access/types';

/** Identificador del panel en el RBAC compartido (`common/core/access`). */
export const ROOT_PANEL_ID: PanelId = 'root';

/**
 * Rutas del shell ROOT bajo App Router (contrato `AppRoutes` de la sidebar).
 * `profile` reutiliza el perfil genérico de admin: ROOT accede a todos los
 * paneles (`canAccessPanel` devuelve `true` para ROOT), así que no hace falta
 * una página `/root/profile` dedicada.
 */
export const ROOT_APP_ROUTES = {
  base: '/root',
  profile: '/app/profile',
  stats: '/root/stats',
} as const;
