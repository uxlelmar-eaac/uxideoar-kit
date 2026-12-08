import { ApiError } from '@/common/api/ApiError';
import {
  isAuditorLogLevel,
  isAuditorLogResult,
  type AuditorLogListItem,
  type AuditorLogsListResponse,
} from '../types/auditor.types';

/**
 * Adapta la respuesta de `GET /audit-logs`.
 *
 * Valida de verdad en vez de castear: `level` y `result` son enums del backend
 * y la tabla los usa para elegir clase CSS y color; un valor nuevo (o basura)
 * pintaba una fila sin estilo y sin ningún aviso. Aquí se normaliza a un valor
 * conocido y se dejan explícitos los `null` de los campos opcionales.
 */

function nullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function nullableNumber(value: unknown): number | null {
  const n = Number(value);
  return value == null || Number.isNaN(n) ? null : n;
}

function mapItem(raw: unknown): AuditorLogListItem {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

  return {
    id: String(o.id ?? ''),
    createdAt: typeof o.createdAt === 'string' ? o.createdAt : '',
    // Un nivel desconocido se degrada a ERROR (visible), no se silencia.
    level: isAuditorLogLevel(o.level) ? o.level : 'ERROR',
    action: typeof o.action === 'string' ? o.action : '',
    message: nullableString(o.message),
    result: isAuditorLogResult(o.result) ? o.result : 'PARTIAL',
    actorUserId: nullableNumber(o.actorUserId),
    actorEmail: nullableString(o.actorEmail),
    correlationId: nullableString(o.correlationId),
    ip: nullableString(o.ip),
    userAgent: nullableString(o.userAgent),
    module: nullableString(o.module),
    context: o.context ?? null,
    errorCode: nullableString(o.errorCode),
    errorStack: nullableString(o.errorStack),
    durationMs: nullableNumber(o.durationMs),
  };
}

export function mapAuditorLogsResponse(raw: unknown): AuditorLogsListResponse {
  if (typeof raw !== 'object' || raw === null) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /audit-logs no es un objeto.',
    });
  }

  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.items)) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /audit-logs no trae la lista `items`.',
    });
  }

  return {
    items: o.items.map(mapItem),
    total: Number(o.total ?? 0),
    page: Number(o.page ?? 1),
    limit: Number(o.limit ?? o.items.length),
  };
}
