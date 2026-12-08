/**
 * Lines placed one by one (so any line spacing works, also below 1) and the
 * boxes drawn behind them as ASS vector shapes, with rounded corners.
 */
import { assAlpha, assColor } from './ass-format';
import type { AssCanvas } from './ass-layout';
import type { TextMeasurer } from './font-metrics';
import type { ResolvedFace } from './fonts';
import type { SubtitleStyle } from './schema';

/** One word as drawn: its face and horizontal scale (emphasis included). */
export interface MeasuredWord {
  readonly text: string;
  readonly face: ResolvedFace;
  readonly scaleX: number;
  readonly scaleY: number;
}

export interface PlacedLine {
  /** Indexes of the block words on this line. */
  readonly indexes: readonly number[];
  /** `\pos` of the line (bottom row alignment). */
  readonly x: number;
  readonly bottom: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
  /** Left edge and width of every word of the line, in frame pixels. */
  readonly words: readonly { readonly left: number; readonly width: number }[];
}

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Numpad alignment on the bottom row with the style's column (each line is its own event). */
export const lineAlignmentOf = (style: SubtitleStyle): number =>
  style.position.align === 'left' ? 1 : style.position.align === 'center' ? 2 : 3;

/**
 * Where each line goes. `point` is the block anchor (`anchorPoint`): its row
 * says whether it is the block top, middle or bottom. Line heights follow libass
 * (`\fs` times `\fscy`), and consecutive lines step by `height * lineSpacing`.
 */
export const placeLines = (params: {
  readonly canvas: AssCanvas;
  readonly style: SubtitleStyle;
  readonly fontSize: number;
  readonly point: { readonly x: number; readonly y: number };
  readonly words: readonly MeasuredWord[];
  readonly lines: readonly (readonly number[])[];
  readonly measure: TextMeasurer;
}): PlacedLine[] => {
  const { style, fontSize, point, words, lines, measure } = params;
  const spacing = style.text.letterSpacing * fontSize;
  const widthOf = (word: MeasuredWord, text: string): number =>
    (measure(word.face, text) * fontSize + spacing * [...text].length) * (word.scaleX / 100);
  const shapes = lines.map(indexes => {
    let cursor = 0;
    const spans = indexes.map((index, position) => {
      const word = words[index];
      if (position > 0) cursor += widthOf(words[indexes[position - 1]], ' ');
      const span = { left: cursor, width: widthOf(word, word.text) };
      cursor += span.width;
      return span;
    });
    const height = Math.max(...indexes.map(index => (fontSize * words[index].scaleY) / 100), 1);
    return { indexes, spans, width: cursor, height };
  });
  const steps = shapes.map((shape, index) =>
    index === 0 ? shape.height : shape.height * style.text.lineSpacing,
  );
  const total = steps.reduce((sum, step) => sum + step, 0);
  const row = style.position.anchor.split('-')[0];
  let bottom = row === 'top' ? point.y : row === 'middle' ? point.y - total / 2 : point.y - total;
  return shapes.map((shape, index) => {
    bottom += steps[index];
    const left =
      style.position.align === 'left'
        ? point.x
        : style.position.align === 'right'
          ? point.x - shape.width
          : point.x - shape.width / 2;
    return {
      indexes: shape.indexes,
      x: point.x,
      bottom: Math.round(bottom),
      left,
      width: shape.width,
      height: shape.height,
      words: shape.spans.map(span => ({ left: left + span.left, width: span.width })),
    };
  });
};

/** Box rectangles: one per line, or one around the whole block. */
export const boxRects = (
  style: SubtitleStyle,
  fontSize: number,
  lines: readonly PlacedLine[],
): Rect[] => {
  const padX = style.box.paddingX * fontSize;
  const padY = style.box.paddingY * fontSize;
  const rects = lines.map(line => ({
    left: line.left - padX,
    top: line.bottom - line.height - padY,
    width: line.width + 2 * padX,
    height: line.height + 2 * padY,
  }));
  if (style.box.mode !== 'block' || rects.length === 0) return rects;
  const left = Math.min(...rects.map(rect => rect.left));
  const top = Math.min(...rects.map(rect => rect.top));
  const right = Math.max(...rects.map(rect => rect.left + rect.width));
  const bottom = Math.max(...rects.map(rect => rect.top + rect.height));
  return [{ left, top, width: right - left, height: bottom - top }];
};

/** Cubic handle of a quarter circle (4/3·(√2−1) from the corner). */
const HANDLE = 1 - 0.5523;

/** Rounded rectangle from (0,0) as ASS drawing commands; `radius` is 0..1 of half the short side. */
export const roundedRectPath = (width: number, height: number, radius: number): string => {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const r = Math.round(Math.max(0, Math.min(1, radius)) * (Math.min(w, h) / 2));
  if (r <= 0) return `m 0 0 l ${w} 0 ${w} ${h} 0 ${h}`;
  const k = Math.round(r * HANDLE);
  return [
    `m ${r} 0`,
    `l ${w - r} 0`,
    `b ${w - k} 0 ${w} ${k} ${w} ${r}`,
    `l ${w} ${h - r}`,
    `b ${w} ${h - k} ${w - k} ${h} ${w - r} ${h}`,
    `l ${r} ${h}`,
    `b ${k} ${h} 0 ${h - k} 0 ${h - r}`,
    `l 0 ${r}`,
    `b 0 ${k} ${k} 0 ${r} 0`,
  ].join(' ');
};

/**
 * Text of a drawing event for one rectangle. `placement` turns the rect's top
 * left into `\pos` or `\move` (it gets the point and returns the tag).
 */
export const shapeText = (params: {
  readonly rect: Rect;
  readonly radius: number;
  readonly color: string;
  readonly opacity: number;
  readonly placement: (point: { x: number; y: number }) => string;
  /** Rotation tags shared with the text (`\\org` and `\\frz`). */
  readonly rotation: string;
  readonly fade?: string;
}): string => {
  const { rect, radius, color, opacity, placement, rotation, fade = '' } = params;
  const point = { x: Math.round(rect.left), y: Math.round(rect.top) };
  return (
    `{\\an7${placement(point)}${fade}${rotation}\\p1\\bord0\\shad0\\blur0\\fscx100\\fscy100` +
    `\\1c${assColor(color)}\\1a${assAlpha(opacity)}}${roundedRectPath(rect.width, rect.height, radius)}{\\p0}`
  );
};
