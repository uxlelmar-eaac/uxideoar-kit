/**
 * Entrada del producto local (estudio). El panel del Kit es configuración.
 */
export function productAppUrl(uiUrl: string | null | undefined): string {
  const base = (uiUrl ?? 'http://127.0.0.1:3080').replace(/\/$/, '');
  return `${base}/app`;
}
