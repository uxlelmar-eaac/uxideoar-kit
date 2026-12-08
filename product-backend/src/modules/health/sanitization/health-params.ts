/** Normalización trivial de parámetros de health (plantilla de capa). */
export function sanitizeHealthDetail(
  value: string | undefined,
): string | undefined {
  return value?.trim() || undefined;
}
