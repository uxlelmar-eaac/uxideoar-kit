import { bestOnColor } from './contrast';
import { DEFAULT_PALETTE, PRIMITIVE_PAIRS, type PrimitiveKey } from './primitives';

export type ThemePresetId = 'indigo' | 'graphite-copper' | 'forest' | 'high-contrast';

export interface ThemePreset {
  id: ThemePresetId;
  label: string;
  description: string;
  palette: Record<PrimitiveKey, string>;
}

type BaseKey = Exclude<PrimitiveKey, `--color-on-${string}`>;

/** A preset only picks the 10 base colors; each on-color is the most legible of ink or edge. */
function fromBases(bases: Record<BaseKey, string>): Record<PrimitiveKey, string> {
  const palette = { ...bases } as Record<PrimitiveKey, string>;
  for (const { base, on } of PRIMITIVE_PAIRS) {
    palette[on.key] = bestOnColor(bases[base.key as BaseKey], bases['--color-edge'], bases['--color-ink']);
  }
  return palette;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'indigo',
    label: 'Índigo',
    description: 'La paleta por defecto: índigo con acento coral.',
    palette: { ...DEFAULT_PALETTE },
  },
  {
    id: 'graphite-copper',
    label: 'Grafito y cobre',
    description: 'Grises neutros con marca cobre.',
    palette: fromBases({
      '--color-ink': '#121417',
      '--color-depth': '#0a0b0d',
      '--color-brand': '#8f4a24',
      '--color-brand-alt': '#9ba1aa',
      '--color-tone': '#e0925a',
      '--color-canvas': '#f4f4f2',
      '--color-surface': '#e6e5e1',
      '--color-edge': '#ffffff',
      '--color-affirm': '#1d7748',
      '--color-signal': '#c4303a',
    }),
  },
  {
    id: 'forest',
    label: 'Bosque',
    description: 'Verdes profundos con acento ámbar.',
    palette: fromBases({
      '--color-ink': '#0c130f',
      '--color-depth': '#060a08',
      '--color-brand': '#2b6a4c',
      '--color-brand-alt': '#94aa9e',
      '--color-tone': '#e2b24c',
      '--color-canvas': '#f2f6f2',
      '--color-surface': '#e1e9e3',
      '--color-edge': '#ffffff',
      '--color-affirm': '#1b6e42',
      '--color-signal': '#c23636',
    }),
  },
  {
    id: 'high-contrast',
    label: 'Alto contraste',
    description: 'Negro puro y colores saturados para leer sin esfuerzo.',
    palette: fromBases({
      '--color-ink': '#000000',
      '--color-depth': '#000000',
      '--color-brand': '#3326c4',
      '--color-brand-alt': '#d0d4de',
      '--color-tone': '#ffb224',
      '--color-canvas': '#ffffff',
      '--color-surface': '#f0f0f0',
      '--color-edge': '#ffffff',
      '--color-affirm': '#0a6435',
      '--color-signal': '#b0141e',
    }),
  },
];

/** The preset whose 20 colors match the palette exactly, if any. */
export function matchPreset(palette: Record<PrimitiveKey, string>): ThemePresetId | null {
  const found = THEME_PRESETS.find(preset =>
    (Object.keys(preset.palette) as PrimitiveKey[]).every(
      key => preset.palette[key].toLowerCase() === palette[key]?.toLowerCase(),
    ),
  );
  return found?.id ?? null;
}
