'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getAuditorLogs } from '../api/auditor-logs.api';
import { auditorQueryKeys } from '../model/auditor.query-keys';
import type { AuditorLogsQueryParams } from '../types/auditor.types';

/** `GET /audit-logs` paginado y filtrado. */
export function useAuditorLogs(params: AuditorLogsQueryParams) {
  return useQuery({
    queryKey: auditorQueryKeys.list(params),
    queryFn: ({ signal }) => getAuditorLogs(params, { signal }),
    // Al pasar de página no se vacía la tabla: se mantiene la anterior.
    placeholderData: keepPreviousData,
  });
}
