import { createQueryKeys, type QueryKeyParams } from '@/common/api/query-keys';
import type { AuditorLogsQueryParams } from '../types/auditor.types';

const keys = createQueryKeys('auditor', ['logs']);

/**
 * Claves del panel auditor, construidas con la factoría común
 * (`common/api/query-keys.ts`) igual que las de root y manager.
 */
export const auditorQueryKeys = {
  all: keys.logs.all,
  list: (params: AuditorLogsQueryParams) => keys.logs.list(params as QueryKeyParams),
};
