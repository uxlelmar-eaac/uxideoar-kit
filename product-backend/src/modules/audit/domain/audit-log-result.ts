export type AuditLogResult = 'SUCCESS' | 'FAILURE' | 'PARTIAL';

export const AUDIT_LOG_RESULTS: readonly AuditLogResult[] = [
  'SUCCESS',
  'FAILURE',
  'PARTIAL',
] as const;
