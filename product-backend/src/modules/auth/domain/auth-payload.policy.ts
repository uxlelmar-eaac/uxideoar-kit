export function parseUserIdFromSub(sub: string | number): number | null {
  const n = typeof sub === 'string' ? Number(sub) : sub;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 1) return null;
  return Math.trunc(n);
}
