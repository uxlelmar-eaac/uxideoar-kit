import type { PanelId } from '@/common/core/access/types';

export const AUDITOR_PANEL_ID: PanelId = 'auditor';

export const AUDITOR_APP_ROUTES = {
  base: '/auditor',
  profile: '/auditor/profile',
} as const;
