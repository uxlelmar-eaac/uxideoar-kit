import type { AuditLogLevel } from './audit-log-level';
import type { AuditLogResult } from './audit-log-result';

/**
 * Evento de auditoría estructurado (entrada al dominio).
 * `action` recomendado: `módulo.verbo` (p. ej. `users.update`, `auth.login`).
 */
export type AuditEventInput = {
  level: AuditLogLevel;
  action: string;
  result: AuditLogResult;
  message?: string;
  actorUserId?: number;
  actorEmail?: string;
  correlationId?: string;
  ip?: string;
  userAgent?: string;
  module?: string;
  context?: Record<string, unknown>;
  errorCode?: string;
  errorStack?: string;
  durationMs?: number;
};
