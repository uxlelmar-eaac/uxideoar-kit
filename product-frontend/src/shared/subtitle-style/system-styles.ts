/** The starting gallery every user sees; each user may edit their own copy. */
import { subtitleStyleSchema, type SubtitleStyle, type SubtitleStyleInput } from './schema';

export interface SystemSubtitleStyle {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly style: SubtitleStyle;
}

const define = (
  key: string,
  name: string,
  description: string,
  input: SubtitleStyleInput,
): SystemSubtitleStyle => ({ key, name, description, style: subtitleStyleSchema.parse(input) });

export const CLASSIC_SYSTEM_KEY = 'clasico';

export const SYSTEM_SUBTITLE_STYLES: readonly SystemSubtitleStyle[] = [
  define(CLASSIC_SYSTEM_KEY, 'Clásico', 'Blanco con borde negro, abajo y al centro.', {
    text: { font: { source: 'catalog', id: 'dejavu' }, weight: 700 },
    outline: { width: 0.07 },
  }),
  define('con-caja', 'Con caja', 'Texto blanco sobre una caja oscura por línea.', {
    text: { font: { source: 'catalog', id: 'inter' }, weight: 700 },
    outline: { width: 0 },
    box: { mode: 'line', color: '#000000', opacity: 0.75, paddingX: 0.3, paddingY: 0.15 },
  }),
  define('editorial', 'Editorial', 'Serif elegante con sombra suave, sin borde.', {
    text: { font: { source: 'catalog', id: 'playfair-display' }, weight: 700, sizeScale: 1.05 },
    outline: { width: 0 },
    shadow: { opacity: 0.7, offsetX: 0.03, offsetY: 0.05, blur: 3 },
    enter: { type: 'fade', durationMs: 300 },
    exit: { type: 'fade', durationMs: 200 },
  }),
  define('karaoke', 'Karaoke', 'La línea se llena de color mientras se dice.', {
    text: { font: { source: 'catalog', id: 'poppins' }, weight: 700 },
    outline: { width: 0.08 },
    active: { mode: 'karaoke', color: '#22d3ee' },
  }),
  define(
    'redes',
    'Redes',
    'Montserrat Black en mayúsculas, 1 a 3 palabras, palabra activa amarilla con pop.',
    {
      text: {
        font: { source: 'catalog', id: 'montserrat' },
        weight: 900,
        sizeScale: 1.35,
        textCase: 'upper',
      },
      outline: { width: 0.12 },
      shadow: { opacity: 0.5, offsetX: 0, offsetY: 0.06 },
      position: { anchor: 'middle-center', offsetY: 18 },
      chunking: { mode: 'short', maxLines: 2 },
      enter: { type: 'pop', durationMs: 180 },
      active: { mode: 'color-scale', color: '#facc15', scale: 1.15 },
      emphasis: { enabled: true, color: '#22c55e' },
    },
  ),
  define('pill', 'Pill', 'La palabra que suena va sobre una cápsula de color.', {
    text: { font: { source: 'catalog', id: 'poppins' }, weight: 700, sizeScale: 1.15 },
    outline: { width: 0.05 },
    chunking: { mode: 'count', count: 4, maxLines: 2 },
    active: { mode: 'pill', boxColor: '#7c3aed', boxRadius: 0.4 },
  }),
  define('minimo', 'Mínimo', 'Texto pequeño y limpio con sombra ligera.', {
    text: { font: { source: 'catalog', id: 'inter' }, weight: 400, sizeScale: 0.85 },
    outline: { width: 0 },
    shadow: { opacity: 0.6, offsetX: 0, offsetY: 0.04, blur: 2 },
  }),
  define(
    'maquina-de-escribir',
    'Máquina de escribir',
    'Las letras aparecen una a una en monoespaciada.',
    {
      text: { font: { source: 'catalog', id: 'jetbrains-mono' }, weight: 700 },
      outline: { width: 0 },
      box: { mode: 'block', color: '#111111', opacity: 0.8, paddingX: 0.4, paddingY: 0.25 },
      position: { align: 'left' },
      enter: { type: 'typewriter', unit: 'letter', durationMs: 700, staggerMs: 0 },
    },
  ),
  define('papel', 'Papel', 'Texto oscuro sobre caja blanca, como recortes de papel.', {
    text: { font: { source: 'catalog', id: 'dejavu' }, weight: 700 },
    fill: { color: '#202020' },
    outline: { width: 0 },
    box: { mode: 'line', color: '#ffffff', opacity: 1, paddingX: 0.2, paddingY: 0.12 },
    position: { anchor: 'middle-center' },
  }),
  define('mono', 'Mono', 'Monoespaciada blanca con borde fino, estilo plano técnico.', {
    text: { font: { source: 'catalog', id: 'jetbrains-mono' }, weight: 400 },
    outline: { width: 0.03, color: '#051a40' },
    position: { anchor: 'middle-center' },
  }),
];

export const findSystemStyle = (key: string | null | undefined): SystemSubtitleStyle | null =>
  SYSTEM_SUBTITLE_STYLES.find(style => style.key === key) ?? null;

export const classicSubtitleStyle = (): SubtitleStyle => findSystemStyle(CLASSIC_SYSTEM_KEY)!.style;
