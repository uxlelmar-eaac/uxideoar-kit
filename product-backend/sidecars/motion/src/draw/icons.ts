/**
 * Line pictograms of the backend's SCENE_ICONS, as SVG paths in a 100×100
 * box. Drawn as strokes so the whiteboard can reveal them like a pen.
 */
import { Path2D, type SKRSContext2D } from '@napi-rs/canvas';
import { clamp } from './kit.ts';

export const ICON_PATHS: Readonly<Record<string, string>> = {
  lightbulb:
    'M50 12 C30 12 20 28 20 42 C20 54 28 60 33 68 L33 76 L67 76 L67 68 C72 60 80 54 80 42 C80 28 70 12 50 12 Z M38 84 L62 84 M42 92 L58 92 M50 76 L50 52 M42 46 L50 52 L58 46',
  gear:
    'M50 30 A20 20 0 1 0 50.1 30 Z M50 8 L50 20 M50 80 L50 92 M8 50 L20 50 M80 50 L92 50 M20 20 L29 29 M71 71 L80 80 M80 20 L71 29 M29 71 L20 80 M50 42 A8 8 0 1 0 50.1 42 Z',
  chart: 'M12 88 L88 88 M12 88 L12 12 M24 88 L24 60 L36 60 L36 88 M46 88 L46 40 L58 40 L58 88 M68 88 L68 24 L80 24 L80 88',
  person: 'M50 14 A14 14 0 1 0 50.1 14 Z M24 90 C24 64 36 52 50 52 C64 52 76 64 76 90 Z',
  arrow: 'M10 50 L82 50 M62 30 L84 50 L62 70',
  check: 'M14 52 L38 76 L86 24',
  clock: 'M50 10 A40 40 0 1 0 50.1 10 Z M50 26 L50 50 L68 62',
  globe:
    'M50 10 A40 40 0 1 0 50.1 10 Z M10 50 L90 50 M50 10 C30 30 30 70 50 90 M50 10 C70 30 70 70 50 90 M18 28 L82 28 M18 72 L82 72',
  money:
    'M10 26 L90 26 L90 74 L10 74 Z M50 36 A14 14 0 1 0 50.1 36 Z M20 36 C24 36 26 34 26 30 M80 64 C76 64 74 66 74 70',
  heart: 'M50 86 C20 64 8 46 14 30 C20 14 42 12 50 30 C58 12 80 14 86 30 C92 46 80 64 50 86 Z',
  star: 'M50 8 L61 38 L92 38 L67 57 L76 88 L50 70 L24 88 L33 57 L8 38 L39 38 Z',
  book: 'M50 22 C40 14 22 14 10 18 L10 82 C22 78 40 78 50 86 C60 78 78 78 90 82 L90 18 C78 14 60 14 50 22 Z M50 22 L50 86',
  rocket:
    'M50 8 C66 22 70 44 64 66 L36 66 C30 44 34 22 50 8 Z M50 30 A7 7 0 1 0 50.1 30 Z M36 56 L22 70 L34 72 M64 56 L78 70 L66 72 M42 72 L50 92 L58 72',
  phone: 'M30 8 L70 8 L70 92 L30 92 Z M30 20 L70 20 M30 78 L70 78 M46 85 L54 85',
};

const ICON_PATH_LENGTH = 900;
const cache = new Map<string, Path2D>();

const pathOf = (name: string): Path2D | null => {
  const svg = ICON_PATHS[name];
  if (!svg) return null;
  let path = cache.get(name);
  if (!path) {
    path = new Path2D(svg);
    cache.set(name, path);
  }
  return path;
};

/** Draws the icon in a `size` box centred on (cx, cy); `progress` below 1 draws it partially, like a pen. */
export const drawIcon = (
  ctx: SKRSContext2D,
  name: string,
  cx: number,
  cy: number,
  size: number,
  colour: string,
  progress = 1,
): void => {
  const path = pathOf(name);
  if (!path || progress <= 0) return;
  const scale = size / 100;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(scale, scale);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (progress < 1) {
    ctx.setLineDash([ICON_PATH_LENGTH, ICON_PATH_LENGTH]);
    ctx.lineDashOffset = ICON_PATH_LENGTH * (1 - clamp(progress));
  }
  ctx.stroke(path);
  ctx.restore();
};
