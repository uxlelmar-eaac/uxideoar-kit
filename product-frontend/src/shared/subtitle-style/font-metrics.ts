/**
 * Advance widths read from a TrueType/OpenType file, scaled the way libass
 * sizes text: `\fs` is the OS/2 win ascent + descent (else hhea), so a glyph
 * is `advance / height` font sizes wide. Used to place drawn boxes and pills.
 */
import type { ResolvedFace } from './fonts';

export interface FontMetrics {
  /** Font units that `\fs` maps to (libass "real dim" height). */
  readonly height: number;
  /** Advance of a code point in font units (the .notdef advance when missing). */
  readonly advanceOf: (codePoint: number) => number;
}

/** Width of `text` at `\fs1`, `\fscx100` and no spacing, in font sizes. */
export type TextMeasurer = (face: ResolvedFace, text: string) => number;

/** Average advance of a letter, in font sizes (the wrapping estimate). */
export const AVERAGE_LETTER_WIDTH = 0.56;

export const estimateTextWidth: TextMeasurer = (_face, text) =>
  [...text].length * AVERAGE_LETTER_WIDTH;

type Tables = Record<string, { offset: number; length: number }>;

const tablesOf = (view: DataView): Tables => {
  const count = view.getUint16(4);
  const tables: Tables = {};
  for (let index = 0; index < count; index += 1) {
    const at = 12 + index * 16;
    const tag = String.fromCharCode(
      view.getUint8(at),
      view.getUint8(at + 1),
      view.getUint8(at + 2),
      view.getUint8(at + 3),
    );
    tables[tag] = { offset: view.getUint32(at + 8), length: view.getUint32(at + 12) };
  }
  return tables;
};

/** Same order as libass `set_font_metrics`: win metrics, then hhea, then typo, then the em. */
const heightOf = (view: DataView, tables: Tables): number => {
  const os2 = tables['OS/2'];
  const hhea = tables.hhea;
  if (os2 && os2.length >= 78) {
    const win = view.getInt16(os2.offset + 74) + view.getInt16(os2.offset + 76);
    if (win !== 0) return win;
  }
  if (hhea) {
    const height = view.getInt16(hhea.offset + 4) - view.getInt16(hhea.offset + 6);
    if (height > 0) return height;
  }
  if (os2 && os2.length >= 72) {
    const typo = view.getInt16(os2.offset + 68) - view.getInt16(os2.offset + 70);
    if (typo > 0) return typo;
  }
  return tables.head ? view.getUint16(tables.head.offset + 18) : 1000;
};

type GlyphLookup = (codePoint: number) => number;

const format12 = (view: DataView, at: number): GlyphLookup => {
  const groups = view.getUint32(at + 12);
  return codePoint => {
    let low = 0;
    let high = groups - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const group = at + 16 + middle * 12;
      const start = view.getUint32(group);
      const end = view.getUint32(group + 4);
      if (codePoint < start) high = middle - 1;
      else if (codePoint > end) low = middle + 1;
      else return view.getUint32(group + 8) + (codePoint - start);
    }
    return 0;
  };
};

const format4 = (view: DataView, at: number): GlyphLookup => {
  const segments = view.getUint16(at + 6) / 2;
  const ends = at + 14;
  const starts = ends + segments * 2 + 2;
  const deltas = starts + segments * 2;
  const rangeOffsets = deltas + segments * 2;
  return codePoint => {
    if (codePoint > 0xffff) return 0;
    for (let segment = 0; segment < segments; segment += 1) {
      if (codePoint > view.getUint16(ends + segment * 2)) continue;
      const start = view.getUint16(starts + segment * 2);
      if (codePoint < start) return 0;
      const delta = view.getInt16(deltas + segment * 2);
      const rangeAt = rangeOffsets + segment * 2;
      const rangeOffset = view.getUint16(rangeAt);
      if (rangeOffset === 0) return (codePoint + delta) & 0xffff;
      const glyph = view.getUint16(rangeAt + rangeOffset + (codePoint - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };
};

const cmapOf = (view: DataView, tables: Tables): GlyphLookup => {
  const cmap = tables.cmap;
  if (!cmap) return () => 0;
  const count = view.getUint16(cmap.offset + 2);
  const subtables: { platform: number; encoding: number; at: number; format: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const record = cmap.offset + 4 + index * 8;
    const at = cmap.offset + view.getUint32(record + 4);
    subtables.push({
      platform: view.getUint16(record),
      encoding: view.getUint16(record + 2),
      at,
      format: view.getUint16(at),
    });
  }
  const full = subtables.find(
    table => table.format === 12 && (table.platform === 3 || table.platform === 0),
  );
  if (full) return format12(view, full.at);
  const basic = subtables.find(
    table =>
      table.format === 4 &&
      (table.platform === 0 || (table.platform === 3 && table.encoding === 1)),
  );
  return basic ? format4(view, basic.at) : () => 0;
};

/** Metrics of a .ttf/.otf, or null when the bytes are not a font this reader knows. */
export const parseFontMetrics = (bytes: Uint8Array): FontMetrics | null => {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const tables = tablesOf(view);
    const hhea = tables.hhea;
    const hmtx = tables.hmtx;
    if (!hhea || !hmtx) return null;
    const metricCount = Math.max(1, view.getUint16(hhea.offset + 34));
    const glyphOf = cmapOf(view, tables);
    const advanceOfGlyph = (glyph: number): number =>
      view.getUint16(hmtx.offset + Math.min(glyph, metricCount - 1) * 4);
    const cache = new Map<number, number>();
    return {
      height: heightOf(view, tables),
      advanceOf: codePoint => {
        const known = cache.get(codePoint);
        if (known !== undefined) return known;
        const advance = advanceOfGlyph(glyphOf(codePoint));
        cache.set(codePoint, advance);
        return advance;
      },
    };
  } catch {
    return null;
  }
};

/** Key a face is stored under in a metrics map (`catalog:<file>` or `user:<id>`). */
export const faceKey = (face: Pick<ResolvedFace, 'source' | 'file'>): string =>
  `${face.source}:${face.file}`;

/** Measures with the face's own metrics, or the estimate when they are not loaded. */
export const createTextMeasurer =
  (metricsOf: (face: ResolvedFace) => FontMetrics | null | undefined): TextMeasurer =>
  (face, text) => {
    const metrics = metricsOf(face);
    if (!metrics || metrics.height <= 0) return estimateTextWidth(face, text);
    let units = 0;
    for (const letter of text) units += metrics.advanceOf(letter.codePointAt(0) ?? 32);
    return units / metrics.height;
  };
