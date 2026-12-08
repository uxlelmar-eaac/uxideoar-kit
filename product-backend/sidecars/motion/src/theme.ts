/**
 * Colours and type per visual style of the backend (`render/domain/visual-style.ts`),
 * so a designed clip matches the stills of the same video.
 */

export interface Palette {
  readonly background: string;
  readonly backgroundAlt: string;
  readonly ink: string;
  readonly inkSoft: string;
  readonly accent: string;
  readonly accentAlt: string;
  readonly paper: string;
  readonly font: string;
  readonly displayFont: string;
  readonly handFont: string;
  readonly monoFont: string;
  /** Chart and character colours, in order. */
  readonly series: readonly string[];
}

const SANS = 'Lato, "DejaVu Sans", "Liberation Sans", sans-serif';
const HAND = '"Comic Neue", "Patrick Hand", "Comic Sans MS", Lato, sans-serif';
const MONO = '"DejaVu Sans Mono", "Liberation Mono", monospace';

const base: Palette = {
  background: '#0f172a',
  backgroundAlt: '#1e293b',
  ink: '#f8fafc',
  inkSoft: '#cbd5e1',
  accent: '#38bdf8',
  accentAlt: '#f472b6',
  paper: '#fbfaf5',
  font: SANS,
  displayFont: SANS,
  handFont: HAND,
  monoFont: MONO,
  series: ['#38bdf8', '#f472b6', '#facc15', '#4ade80', '#a78bfa', '#fb923c', '#2dd4bf', '#f87171'],
};

const PALETTES: Record<string, Partial<Palette>> = {
  'neon-hologram': {
    background: '#050816',
    backgroundAlt: '#0b1a3a',
    accent: '#22d3ee',
    accentAlt: '#a855f7',
    series: ['#22d3ee', '#a855f7', '#38bdf8', '#e879f9', '#67e8f9', '#c084fc'],
  },
  'neon-cyberpunk': {
    background: '#12001f',
    backgroundAlt: '#2a0845',
    accent: '#ff2bd6',
    accentAlt: '#00f0ff',
    series: ['#ff2bd6', '#00f0ff', '#fde047', '#ff6b00', '#7c3aed', '#22c55e'],
  },
  'paper-cutout': {
    background: '#f4e9d8',
    backgroundAlt: '#e8d5b7',
    ink: '#3b2f2f',
    inkSoft: '#6b5b4f',
    accent: '#e4572e',
    accentAlt: '#17bebb',
    series: ['#e4572e', '#17bebb', '#ffc914', '#76b041', '#2e282a', '#a05195'],
  },
  'paper-isometric': {
    background: '#eef2f7',
    backgroundAlt: '#dbe4ef',
    ink: '#1f2937',
    inkSoft: '#4b5563',
    accent: '#6366f1',
    accentAlt: '#f59e0b',
    series: ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#8b5cf6'],
  },
  blueprint: {
    background: '#0b3d91',
    backgroundAlt: '#0a2f6e',
    ink: '#e6f0ff',
    inkSoft: '#a9c4f5',
    accent: '#ffffff',
    accentAlt: '#7dd3fc',
    series: ['#ffffff', '#7dd3fc', '#bae6fd', '#93c5fd', '#e0f2fe', '#60a5fa'],
  },
  thermal: {
    background: '#14002b',
    backgroundAlt: '#3b0764',
    accent: '#f97316',
    accentAlt: '#facc15',
    series: ['#f97316', '#facc15', '#ef4444', '#a855f7', '#fde68a', '#dc2626'],
  },
  anime: {
    background: '#1e1b4b',
    backgroundAlt: '#312e81',
    accent: '#fb7185',
    accentAlt: '#fde047',
    series: ['#fb7185', '#fde047', '#60a5fa', '#34d399', '#c084fc', '#f97316'],
  },
  'digital-rain': {
    background: '#020a02',
    backgroundAlt: '#062006',
    ink: '#d1fae5',
    inkSoft: '#6ee7b7',
    accent: '#22c55e',
    accentAlt: '#a3e635',
    font: MONO,
    displayFont: MONO,
    series: ['#22c55e', '#a3e635', '#4ade80', '#86efac', '#16a34a', '#bef264'],
  },
  watercolor: {
    background: '#fdf6ec',
    backgroundAlt: '#f3e3cf',
    ink: '#33415c',
    inkSoft: '#5c677d',
    accent: '#5fa8d3',
    accentAlt: '#e07a5f',
    series: ['#5fa8d3', '#e07a5f', '#81b29a', '#f2cc8f', '#9d8189', '#3d405b'],
  },
  claymation: {
    background: '#ffe8d6',
    backgroundAlt: '#ffd7ba',
    ink: '#3d2c2e',
    inkSoft: '#6d4c41',
    accent: '#ff7f50',
    accentAlt: '#2a9d8f',
    series: ['#ff7f50', '#2a9d8f', '#e9c46a', '#264653', '#f4a261', '#e76f51'],
  },
};

export const paletteFor = (visualStyleId: string | null): Palette => ({
  ...base,
  ...(visualStyleId ? PALETTES[visualStyleId] ?? {} : {}),
});

/** True when the palette is dark, so overlays and shadows pick the right tone. */
export const isDark = (palette: Palette): boolean => {
  const hex = palette.background.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
};
