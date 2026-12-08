/**
 * Kit local: entrada directa a `/app` sin login ni «Salir».
 * `NEXT_PUBLIC_*` (build) y/o `KIT_LOCAL_MODE` (runtime Docker/middleware).
 */
export function isKitLocalMode(): boolean {
  const publicFlag = process.env.NEXT_PUBLIC_KIT_LOCAL_MODE?.trim().toLowerCase();
  if (publicFlag === 'true') return true;
  return process.env.KIT_LOCAL_MODE?.trim().toLowerCase() === 'true';
}
