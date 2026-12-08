import type {
  AuditorLogLevel,
  AuditorLogResult,
  AuditorLogsQueryParams,
} from '../types/auditor.types';

/** Borrador de filtros tal como vive en el estado del componente. */
export interface AuditorFilters {
  level: AuditorLogLevel | '';
  action: string;
  actorUserId: string;
  correlationId: string;
  result: AuditorLogResult | '';
  fromLocal: string;
  toLocal: string;
}

export const EMPTY_AUDITOR_FILTERS: AuditorFilters = {
  level: '',
  action: '',
  actorUserId: '',
  correlationId: '',
  result: '',
  fromLocal: '',
  toLocal: '',
};

/** Rol normalizado en mayúsculas para comparar con `'ROOT'`. */
export function normalizeRole(client: unknown): string {
  const raw = (client as { role?: unknown } | null)?.role;
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

/** Convierte filtros aplicados + paginación en params de `useAuditorLogs`. */
export function buildAuditorQueryParams(
  applied: AuditorFilters,
  page: number,
  limit: number,
): AuditorLogsQueryParams {
  const actor =
    applied.actorUserId.trim() === ''
      ? undefined
      : Number.parseInt(applied.actorUserId, 10);
  const from =
    applied.fromLocal.trim() === ''
      ? undefined
      : new Date(applied.fromLocal).toISOString();
  const to =
    applied.toLocal.trim() === ''
      ? undefined
      : new Date(applied.toLocal).toISOString();
  return {
    page,
    limit,
    ...(applied.level ? { level: applied.level } : {}),
    ...(applied.action.trim() ? { action: applied.action.trim() } : {}),
    ...(actor != null && !Number.isNaN(actor) ? { actorUserId: actor } : {}),
    ...(applied.correlationId.trim()
      ? { correlationId: applied.correlationId.trim() }
      : {}),
    ...(applied.result ? { result: applied.result } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
}
