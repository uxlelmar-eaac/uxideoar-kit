const SENSITIVE_KEY =
  /^(password|passwordhash|secret|token|authorization|cookie|refreshtoken|accesstoken)$/i;

/**
 * Evita persistir secretos en `context` (defensa en profundidad).
 */
export function sanitizeAuditContext(
  context: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!context || typeof context !== 'object') return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(context)) {
    if (SENSITIVE_KEY.test(k)) {
      out[k] = '[REDACTED]';
    } else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      out[k] = sanitizeAuditContext(v as Record<string, unknown>) ?? {};
    } else {
      out[k] = v;
    }
  }
  return out;
}
