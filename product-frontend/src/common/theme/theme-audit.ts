import { contrastRatio, hexToRgb, wcagLevel, type WcagLevel } from './contrast';
import type { PrimitiveKey } from './primitives';

/** Same result as `color-mix(in srgb, first weight, second)`, or null if a color is invalid. */
export function mixHex(first: string, second: string, weightOfFirst: number): string | null {
  const firstRgb = hexToRgb(first);
  const secondRgb = hexToRgb(second);
  if (!firstRgb || !secondRgb) return null;
  const channels = firstRgb.map((channel, index) =>
    Math.round(channel * weightOfFirst + secondRgb[index] * (1 - weightOfFirst)),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Text tokens of tokens/semantic-color.css that are a mix of two primitives.
 * Must mirror the color-mix() weights there: [first, second, weight of first].
 */
export const DERIVED_TEXT_COLORS = {
  '--text-brand': ['--color-brand', '--color-edge', 0.55],
  '--text-error': ['--color-signal', '--color-edge', 0.6],
  '--text-success': ['--color-affirm', '--color-edge', 0.6],
} as const satisfies Record<string, readonly [PrimitiveKey, PrimitiveKey, number]>;

export type DerivedTextKey = keyof typeof DERIVED_TEXT_COLORS;
type AuditedColor = PrimitiveKey | DerivedTextKey;

export interface ContrastCheck {
  id: string;
  /** Descripción legible de la combinación evaluada. */
  label: string;
  fg: AuditedColor;
  bg: AuditedColor;
  ratio: number | null;
  level: WcagLevel;
  /** true si la combinación se usa de verdad en la interfaz (no solo nominal). */
  real: boolean;
}

/**
 * Combinaciones NOMINALES: cada par base ↔ on-color del catálogo.
 * Son las que ya validaba el editor, pero casi ninguna se usa tal cual.
 */
const NOMINAL_PAIRS: Array<[AuditedColor, AuditedColor, string]> = [
  ['--color-on-ink', '--color-ink', 'Texto sobre Ink'],
  ['--color-on-depth', '--color-depth', 'Texto sobre Depth'],
  ['--color-on-brand', '--color-brand', 'Texto sobre Brand'],
  ['--color-on-brand-alt', '--color-brand-alt', 'Texto sobre Brand alt'],
  ['--color-on-tone', '--color-tone', 'Texto sobre Tone'],
  ['--color-on-canvas', '--color-canvas', 'Texto sobre Canvas'],
  ['--color-on-surface', '--color-surface', 'Texto sobre Surface'],
  ['--color-on-edge', '--color-edge', 'Texto sobre Edge'],
  ['--color-on-affirm', '--color-affirm', 'Texto sobre Affirm'],
  ['--color-on-signal', '--color-signal', 'Texto sobre Signal'],
];

/**
 * Combinaciones REALES de la interfaz.
 *
 * La app es oscura: el texto es `--color-edge` sobre `--color-ink` y sobre
 * `--color-brand`, y los acentos son `--color-tone` sobre `--color-ink`.
 * Brand, error and success are never used as text straight on the background:
 * their lightened tokens are, so those are the ones audited.
 */
const REAL_PAIRS: Array<[AuditedColor, AuditedColor, string]> = [
  ['--color-edge', '--color-ink', 'Texto principal sobre el fondo de la app'],
  ['--color-edge', '--color-brand', 'Texto sobre superficies de marca (botones, tarjetas)'],
  ['--color-edge', '--color-depth', 'Texto sobre modales y superficies hundidas'],
  ['--color-tone', '--color-ink', 'Acentos y anillo de foco sobre el fondo de la app'],
  ['--color-brand-alt', '--color-ink', 'Texto secundario sobre el fondo de la app'],
  ['--color-edge', '--color-signal', 'Texto sobre estados de error'],
  ['--color-edge', '--color-affirm', 'Texto sobre estados de éxito'],
  ['--text-brand', '--color-ink', 'Enlaces y texto de marca sobre el fondo de la app'],
  ['--text-error', '--color-ink', 'Mensajes de error sobre el fondo de la app'],
  ['--text-success', '--color-ink', 'Mensajes de éxito sobre el fondo de la app'],
];

function resolveColor(palette: Record<PrimitiveKey, string>, key: AuditedColor): string | null {
  if (key in DERIVED_TEXT_COLORS) {
    const [first, second, weight] = DERIVED_TEXT_COLORS[key as DerivedTextKey];
    return mixHex(palette[first], palette[second], weight);
  }
  return palette[key as PrimitiveKey];
}

function build(
  palette: Record<PrimitiveKey, string>,
  pairs: Array<[AuditedColor, AuditedColor, string]>,
  real: boolean,
): ContrastCheck[] {
  return pairs.map(([fg, bg, label]) => {
    const fgHex = resolveColor(palette, fg);
    const bgHex = resolveColor(palette, bg);
    const ratio = fgHex && bgHex ? contrastRatio(fgHex, bgHex) : null;
    return { id: `${fg}|${bg}`, label, fg, bg, ratio, level: wcagLevel(ratio), real };
  });
}

/** Audita la paleta completa: combinaciones reales primero, luego nominales. */
export function auditPalette(palette: Record<PrimitiveKey, string>): ContrastCheck[] {
  return [...build(palette, REAL_PAIRS, true), ...build(palette, NOMINAL_PAIRS, false)];
}

/** Combinaciones que NO alcanzan el mínimo AA de texto (4.5:1). */
export function failingChecks(checks: ContrastCheck[]): ContrastCheck[] {
  return checks.filter(c => c.level === 'fail');
}
