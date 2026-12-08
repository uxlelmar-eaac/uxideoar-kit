export type AuditLogLevel = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export const AUDIT_LOG_LEVELS: readonly AuditLogLevel[] = [
  'INFO',
  'WARNING',
  'ERROR',
  'CRITICAL',
] as const;
