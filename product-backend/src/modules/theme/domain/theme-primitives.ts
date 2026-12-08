/**
 * Los 20 primitivos de color editables por el usuario.
 * DEBEN coincidir exactamente con los definidos en el frontend
 * (globals.css :root y common/theme/primitives.ts).
 *
 * Si se agregan/quitan primitivos, actualizar ambos lados.
 */
export const THEME_PRIMITIVE_KEYS = [
  // 10 base
  '--color-ink',
  '--color-depth',
  '--color-brand',
  '--color-brand-alt',
  '--color-tone',
  '--color-canvas',
  '--color-surface',
  '--color-edge',
  '--color-affirm',
  '--color-signal',
  // 10 on-color (texto sobre cada base)
  '--color-on-ink',
  '--color-on-depth',
  '--color-on-brand',
  '--color-on-brand-alt',
  '--color-on-tone',
  '--color-on-canvas',
  '--color-on-surface',
  '--color-on-edge',
  '--color-on-affirm',
  '--color-on-signal',
] as const;

export type ThemePrimitiveKey = (typeof THEME_PRIMITIVE_KEYS)[number];

/** Acepta #rgb o #rrggbb (con o sin mayúsculas). */
export const HEX_COLOR_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
