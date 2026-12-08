/**
 * Utilidades de contraste WCAG 2.1 para el editor de colores.
 * Todo el cálculo es en el cliente (no requiere red).
 */

import { DEFAULT_PALETTE } from './primitives';

function expandHex(hex: string): string {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) {
    h = h
      .split('')
      .map((c) => c + c)
      .join('');
  }
  return h;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const h = expandHex(hex);
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function channelLuminance(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(channelLuminance);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Ratio de contraste 1..21 entre dos colores, o null si alguno es inválido. */
export function contrastRatio(fg: string, bg: string): number | null {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  if (l1 === null || l2 === null) return null;
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export type WcagLevel = 'AAA' | 'AA' | 'AA-large' | 'fail';

export function wcagLevel(ratio: number | null): WcagLevel {
  if (ratio === null) return 'fail';
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  if (ratio >= 3) return 'AA-large';
  return 'fail';
}

/**
 * Devuelve el mejor "on-color" (texto) para un fondo dado eligiendo entre
 * un claro y un oscuro (por defecto los extremos del sistema: edge e ink).
 * Garantiza el mayor contraste posible sin inventar tonos ilegibles.
 */
export function bestOnColor(
  baseHex: string,
  lightHex = DEFAULT_PALETTE['--color-edge'],
  darkHex = DEFAULT_PALETTE['--color-ink'],
): string {
  const withLight = contrastRatio(lightHex, baseHex) ?? 0;
  const withDark = contrastRatio(darkHex, baseHex) ?? 0;
  return withDark >= withLight ? darkHex : lightHex;
}
