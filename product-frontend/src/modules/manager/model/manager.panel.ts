import type { PanelId } from '@/common/core/access/types';

export const MANAGER_PANEL_ID: PanelId = 'manager';

export const MANAGER_APP_ROUTES = {
  base: '/manager',
  profile: '/manager/profile',
} as const;
