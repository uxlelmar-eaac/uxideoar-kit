/**
 * FUENTE ÚNICA de los breakpoints de la aplicación (lado JavaScript).
 *
 * Los mismos 4 valores están declarados como @custom-media en
 * `src/common/styles/media.css`, que es lo que consume el CSS (var() no
 * funciona dentro de @media, por eso no puede haber un único literal).
 * Si cambias uno, cámbialo también allí.
 *
 * Antes había 19 condiciones de media query distintas con 17 valores en px y
 * solapamientos de 1px reales (320/319, 480/479, 768/767, 1024/1023,
 * 1440/1439/1441), y este archivo solo se importaba en 1 sitio.
 */
export const BREAKPOINTS = {
  /** Móvil grande. */
  sm: 480,
  /** Tablet: frontera entre la navegación móvil y la de escritorio. */
  md: 768,
  /** Escritorio. */
  lg: 1024,
  /** Escritorio ancho. */
  xl: 1280,
} as const;

export type BreakpointName = keyof typeof BREAKPOINTS;

/** Ancho máximo que se considera "móvil" (por debajo del breakpoint md). */
export const MOBILE_MAX_WIDTH = BREAKPOINTS.md - 1;

/** `(min-width: …)` equivalente al @custom-media del mismo nombre. */
export function minWidthQuery(name: BreakpointName): string {
  return `(min-width: ${BREAKPOINTS[name]}px)`;
}

/** `(max-width: …)` equivalente al @custom-media `--below-*`. */
export function belowQuery(name: BreakpointName): string {
  return `(max-width: ${BREAKPOINTS[name] - 0.02}px)`;
}
