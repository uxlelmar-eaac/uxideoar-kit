import { createQueryKeys, type QueryKeyParams } from '@/common/api/query-keys';
import type { RootUsersParams } from '../types/root.types';

const keys = createQueryKeys('root', ['users', 'dashboard', 'stats']);

/**
 * Claves del panel ROOT, construidas con la factoría común
 * (`common/api/query-keys.ts`) igual que las de auditor y manager.
 *
 * `rootQueryKeys.all` sigue siendo el prefijo para invalidar el panel entero
 * tras cualquier mutación de usuarios.
 */
export const rootQueryKeys = {
  all: keys.all,
  dashboard: () => keys.dashboard.all,
  stats: () => keys.stats.all,
  users: (params: RootUsersParams = {}) => keys.users.list(params as QueryKeyParams),
  user: (userId: number) => keys.users.detail(userId),
};
