import type { PanelId } from '@/common/core/access/types';

/** Identificador del panel en el RBAC compartido (`common/core/access`). */
export const ADMIN_PANEL_ID: PanelId = 'admin';

/** Rutas públicas del shell admin bajo App Router. */
export const ADMIN_APP_ROUTES = {
  base: '/app',
  profile: '/app/profile',
} as const;
