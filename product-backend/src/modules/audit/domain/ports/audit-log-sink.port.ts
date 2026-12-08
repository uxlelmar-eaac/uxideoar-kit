import type { AuditEventInput } from '../audit-event.input';

/**
 * Puerto de persistencia de auditoría. Implementación típica: Prisma;
 * futuro: cola, OpenSearch, S3, etc.
 */
export interface AuditLogSinkPort {
  append(event: AuditEventInput): Promise<void>;
}

export const AUDIT_LOG_SINK = Symbol('AUDIT_LOG_SINK');
