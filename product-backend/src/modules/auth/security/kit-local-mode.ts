/**
 * Modo Kit local: sin pantalla de login. Identidad = usuario seed
 * (`SUR_SEED_EMAIL`). Solo con `KIT_LOCAL_MODE=true` (Uxideoar Kit).
 */
export function isKitLocalMode(): boolean {
  return process.env.KIT_LOCAL_MODE?.trim().toLowerCase() === 'true';
}
