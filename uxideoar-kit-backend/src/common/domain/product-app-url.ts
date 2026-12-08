/**
 * URL de entrada del producto local: la UI de Uxideoar en `/app`.
 * El panel del Kit (:3081) es solo configuración local, no el home.
 */
export function productAppUrl(uiUrl: string | null | undefined): string {
  const base = (uiUrl ?? 'http://127.0.0.1:3080').replace(/\/$/, '');
  return `${base}/app`;
}
