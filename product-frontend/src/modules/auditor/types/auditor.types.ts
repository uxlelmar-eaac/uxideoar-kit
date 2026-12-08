/**
 * Contrato de los logs de auditoría.
 *
 * `AUDITOR_LOG_LEVELS` y `AUDITOR_LOG_RESULTS` deben coincidir con los enums
 * `AuditLogLevel` y `AuditLogResult` del esquema de Prisma del backend y con
 * los tipos de dominio de su módulo de auditoría (mismos valores y mismo orden).
 */

export const AUDITOR_LOG_LEVELS = ['INFO', 'WARNING', 'ERROR', 'CRITICAL'] as const;
export type AuditorLogLevel = (typeof AUDITOR_LOG_LEVELS)[number];

export const AUDITOR_LOG_RESULTS = ['SUCCESS', 'FAILURE', 'PARTIAL'] as const;
export type AuditorLogResult = (typeof AUDITOR_LOG_RESULTS)[number];

export function isAuditorLogLevel(value: unknown): value is AuditorLogLevel {
  return typeof value === 'string' && (AUDITOR_LOG_LEVELS as readonly string[]).includes(value);
}

export function isAuditorLogResult(value: unknown): value is AuditorLogResult {
  return (
    typeof value === 'string' && (AUDITOR_LOG_RESULTS as readonly string[]).includes(value)
  );
}

export type AuditorLogListItem = {
  id: string;
  createdAt: string;
  level: AuditorLogLevel;
  action: string;
  message: string | null;
  result: AuditorLogResult;
  actorUserId: number | null;
  actorEmail: string | null;
  correlationId: string | null;
  ip: string | null;
  userAgent: string | null;
  module: string | null;
  context: unknown;
  errorCode: string | null;
  /** Solo se devuelve a ROOT; para el resto llega siempre `null`. */
  errorStack: string | null;
  durationMs: number | null;
};

export type AuditorLogsListResponse = {
  items: AuditorLogListItem[];
  total: number;
  page: number;
  limit: number;
};

export type AuditorLogsQueryParams = {
  page?: number;
  limit?: number;
  level?: AuditorLogLevel;
  action?: string;
  actorUserId?: number;
  correlationId?: string;
  result?: AuditorLogResult;
  from?: string;
  to?: string;
};
