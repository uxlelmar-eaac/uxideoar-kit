/**
 * Small drawing helpers shared by every template: easing, staggered timing,
 * text that fits a box, picture backgrounds and stroke reveals.
 */
import { loadImage, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import type { MediaInput } from '../payload.ts';
import { isDark, type Palette } from '../theme.ts';

export const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value));
export const lerp = (from: number, to: number, p: number): number => from + (to - from) * p;
export const easeOutCubic = (p: number): number => 1 - (1 - clamp(p)) ** 3;
export const easeInOutSine = (p: number): number => -(Math.cos(Math.PI * clamp(p)) - 1) / 2;
export const easeOutBack = (p: number): number => {
  const x = clamp(p);
  const c1 = 1.70158;
  return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2;
};

/** Progress (0..1) of an animation that starts at `start` and lasts `length` seconds. */
export const phase = (t: number, start: number, length: number): number => clamp((t - start) / Math.max(0.001, length));

/**
 * Start times of `count` items spread over `window` seconds from `start`,
 * shrunk to fit short scenes so the last item still lands before the end.
 */
export const stagger = (count: number, start: number, window: number, duration: number): number[] => {
  const room = Math.max(0.2, Math.min(window, duration * 0.6 - start));
  const step = count > 1 ? room / (count - 1) : 0;
  return Array.from({ length: count }, (_, index) => start + index * step);
};

export const font = (weight: number | string, size: number, family: string): string => `${weight} ${Math.round(size)}px ${family}`;

export const wrapText = (ctx: SKRSContext2D, text: string, maxWidth: number): string[] => {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/u).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
};

export interface FittedText {
  readonly size: number;
  readonly lines: string[];
  readonly lineHeight: number;
}

/** Largest font size (down to `minSize`) at which the text fits `maxLines` lines of `maxWidth`. */
export const fitText = (
  ctx: SKRSContext2D,
  text: string,
  options: { maxWidth: number; maxLines: number; maxSize: number; minSize: number; weight: number | string; family: string },
): FittedText => {
  for (let size = options.maxSize; size >= options.minSize; size -= 2) {
    ctx.font = font(options.weight, size, options.family);
    const lines = wrapText(ctx, text, options.maxWidth);
    if (lines.length <= options.maxLines) return { size, lines, lineHeight: size * 1.18 };
  }
  ctx.font = font(options.weight, options.minSize, options.family);
  const lines = wrapText(ctx, text, options.maxWidth);
  const kept = lines.slice(0, options.maxLines);
  if (lines.length > options.maxLines) kept[kept.length - 1] = `${kept[kept.length - 1].replace(/\s+\S*$/u, '')}…`;
  return { size: options.minSize, lines: kept, lineHeight: options.minSize * 1.18 };
};

export const roundRect = (ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number): void => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
};

export const loadPicture = async (media: MediaInput | null): Promise<Image | null> => {
  if (media === null) return null;
  try {
    return await loadImage(media.data);
  } catch {
    return null;
  }
};

/** Draws the picture covering the box, with a slow push-in so it never sits still. */
export const drawCover = (ctx: SKRSContext2D, image: Image, x: number, y: number, w: number, h: number, zoom = 1): void => {
  const scale = Math.max(w / image.width, h / image.height) * zoom;
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
};

/** Gradient field with soft drifting shapes; with a picture, the picture dimmed under the palette. */
export const drawBackdrop = (
  ctx: SKRSContext2D,
  palette: Palette,
  width: number,
  height: number,
  t: number,
  duration: number,
  image: Image | null = null,
  dim = 0.62,
): void => {
  const gradient = ctx.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, palette.background);
  gradient.addColorStop(1, palette.backgroundAlt);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  if (image) {
    drawCover(ctx, image, 0, 0, width, height, 1.04 + 0.06 * (t / Math.max(1, duration)));
    ctx.fillStyle = palette.background;
    ctx.globalAlpha = dim;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
  const unit = Math.min(width, height);
  ctx.globalAlpha = isDark(palette) ? 0.1 : 0.14;
  for (let index = 0; index < 5; index += 1) {
    const angle = t * (0.12 + index * 0.03) + index * 1.7;
    const cx = width * (0.15 + 0.18 * index) + Math.cos(angle) * unit * 0.05;
    const cy = height * (0.25 + 0.13 * ((index * 3) % 5)) + Math.sin(angle * 1.3) * unit * 0.05;
    ctx.fillStyle = palette.series[index % palette.series.length];
    ctx.beginPath();
    ctx.arc(cx, cy, unit * (0.08 + 0.03 * (index % 3)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

/** Strokes the path up to `p` (0..1) of its length; `length` is an upper bound of it. */
export const strokeReveal = (ctx: SKRSContext2D, draw: () => void, p: number, length: number): void => {
  ctx.save();
  ctx.setLineDash([length, length]);
  ctx.lineDashOffset = length * (1 - clamp(p));
  draw();
  ctx.stroke();
  ctx.restore();
};

/** Words of a sentence shown one after the other between `start` and `end`. */
export const wordsShown = (text: string, t: number, start: number, end: number): string => {
  const words = text.split(/\s+/u).filter(Boolean);
  const count = Math.ceil(words.length * phase(t, start, end - start));
  return words.slice(0, count).join(' ');
};
