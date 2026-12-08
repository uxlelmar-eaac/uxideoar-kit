/**
 * Catálogo de los 20 primitivos de color del sistema de diseño.
 *
 * Fuente de verdad de los DEFAULTS: common/styles/tokens/primitives.css (:root).
 * Estos valores DEBEN coincidir con ese archivo (lo comprueba primitives.test.ts).
 *
 * El backend valida contra la misma lista de claves
 * (módulo `theme` del backend: domain/theme-primitives.ts).
 *
 * Toda la app deriva sus colores de estos primitivos (vía var(--...)),
 * por eso sobrescribirlos re-tematiza la aplicación completa.
 */

export type PrimitiveKey =
  | '--color-ink'
  | '--color-depth'
  | '--color-brand'
  | '--color-brand-alt'
  | '--color-tone'
  | '--color-canvas'
  | '--color-surface'
  | '--color-edge'
  | '--color-affirm'
  | '--color-signal'
  | '--color-on-ink'
  | '--color-on-depth'
  | '--color-on-brand'
  | '--color-on-brand-alt'
  | '--color-on-tone'
  | '--color-on-canvas'
  | '--color-on-surface'
  | '--color-on-edge'
  | '--color-on-affirm'
  | '--color-on-signal';

export interface PrimitiveDef {
  key: PrimitiveKey;
  /** Etiqueta legible para el editor. */
  label: string;
  /** Descripción breve de para qué sirve. */
  hint: string;
  /** Valor por defecto (idéntico a tokens/primitives.css). */
  default: string;
}

export interface PrimitivePair {
  /** Color de fondo/superficie. */
  base: PrimitiveDef;
  /** Color de texto garantizado sobre el fondo (on-color). */
  on: PrimitiveDef;
}

/** Los 10 pares base ↔ on-color, en orden de edición. */
export const PRIMITIVE_PAIRS: PrimitivePair[] = [
  {
    base: { key: '--color-ink', label: 'Ink (base oscuro)', hint: 'Texto, encabezados, fondo base de la app', default: '#0e1016' },
    on: { key: '--color-on-ink', label: 'Texto sobre Ink', hint: 'Texto legible encima de Ink', default: '#f6f7fb' },
  },
  {
    base: { key: '--color-depth', label: 'Depth (profundidad)', hint: 'Fondos oscuros, modales', default: '#08090d' },
    on: { key: '--color-on-depth', label: 'Texto sobre Depth', hint: 'Texto legible encima de Depth', default: '#eceef5' },
  },
  {
    base: { key: '--color-brand', label: 'Brand (marca primaria)', hint: 'Acción primaria, selección, enlaces', default: '#4c3fd9' },
    on: { key: '--color-on-brand', label: 'Texto sobre Brand', hint: 'Texto legible encima de Brand', default: '#ffffff' },
  },
  {
    base: { key: '--color-brand-alt', label: 'Brand alt (secundaria)', hint: 'Apoyo, info, bordes suaves', default: '#8a93a8' },
    on: { key: '--color-on-brand-alt', label: 'Texto sobre Brand alt', hint: 'Texto legible encima de Brand alt', default: '#0e1016' },
  },
  {
    base: { key: '--color-tone', label: 'Tone (acento cálido)', hint: 'Acento cálido: destacados, grabar y generar', default: '#f08a4b' },
    on: { key: '--color-on-tone', label: 'Texto sobre Tone', hint: 'Texto legible encima de Tone', default: '#0e1016' },
  },
  {
    base: { key: '--color-canvas', label: 'Canvas (fondo claro)', hint: 'Fondo base en tema claro', default: '#f6f7fb' },
    on: { key: '--color-on-canvas', label: 'Texto sobre Canvas', hint: 'Texto legible encima de Canvas', default: '#0e1016' },
  },
  {
    base: { key: '--color-surface', label: 'Surface (superficie)', hint: 'Cards y contenedores sobre canvas', default: '#e7e9f2' },
    on: { key: '--color-on-surface', label: 'Texto sobre Surface', hint: 'Texto legible encima de Surface', default: '#0e1016' },
  },
  {
    base: { key: '--color-edge', label: 'Edge (más claro)', hint: 'Inputs, modales, texto sobre oscuro', default: '#ffffff' },
    on: { key: '--color-on-edge', label: 'Texto sobre Edge', hint: 'Texto legible encima de Edge', default: '#0e1016' },
  },
  {
    base: { key: '--color-affirm', label: 'Affirm (éxito)', hint: 'Verde de éxito', default: '#12804a' },
    on: { key: '--color-on-affirm', label: 'Texto sobre Affirm', hint: 'Texto legible encima de Affirm', default: '#ffffff' },
  },
  {
    base: { key: '--color-signal', label: 'Signal (error)', hint: 'Rojo de alerta/error', default: '#d92d3a' },
    on: { key: '--color-on-signal', label: 'Texto sobre Signal', hint: 'Texto legible encima de Signal', default: '#ffffff' },
  },
];

/** Lista plana de los 20 primitivos. */
export const PRIMITIVES: PrimitiveDef[] = PRIMITIVE_PAIRS.flatMap((p) => [p.base, p.on]);

/** Set de claves válidas (para validar overrides recibidos). */
export const PRIMITIVE_KEYS: PrimitiveKey[] = PRIMITIVES.map((p) => p.key);

/** Mapa clave → valor por defecto. */
export const DEFAULT_PALETTE: Record<PrimitiveKey, string> = PRIMITIVES.reduce(
  (acc, p) => {
    acc[p.key] = p.default;
    return acc;
  },
  {} as Record<PrimitiveKey, string>,
);

/** Overrides = mapa parcial clave→hex. */
export type ThemeOverrides = Partial<Record<PrimitiveKey, string>>;

/** Valida y filtra un objeto arbitrario dejando solo claves de primitivo con hex válido. */
const HEX_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export function sanitizeOverrides(raw: unknown): ThemeOverrides {
  const out: ThemeOverrides = {};
  if (!raw || typeof raw !== 'object') return out;
  const rec = raw as Record<string, unknown>;
  for (const key of PRIMITIVE_KEYS) {
    const v = rec[key];
    if (typeof v === 'string' && HEX_RE.test(v.trim())) {
      out[key] = v.trim().toLowerCase();
    }
  }
  return out;
}
