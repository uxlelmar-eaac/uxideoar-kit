/**
 * One .ass for a whole video: a Style per subtitle style in use and the events
 * for every cue, with its chunking, animations, active word and emphasis. The
 * render burns it with libass and the browser preview draws it with JASSUB.
 */
import { applyTextCase, assTime, num } from './ass-format';
import {
  boxRects,
  lineAlignmentOf,
  placeLines,
  shapeText,
  type MeasuredWord,
  type PlacedLine,
} from './ass-box';
import {
  anchorPoint,
  chunkWords,
  fontSizeOf,
  maxCharsPerLine,
  timeBlocks,
  wrapBlock,
  type AssCanvas,
  type TimedBlock,
} from './ass-layout';
import {
  boxFadeTag,
  fadeTag,
  placementTag,
  slidesPerUnit,
  unitDelay,
  unitSlideTag,
} from './ass-motion';
import {
  eventText,
  restOf,
  STYLE_FORMAT,
  styleLine,
  type SpanWord,
  type StyleContext,
  type Variant,
} from './ass-text';
import { timedWordsOf, type SubtitleCue } from './cues';
import { estimateTextWidth, type TextMeasurer } from './font-metrics';
import type { FontResolver, ResolvedFace } from './fonts';
import type { SubtitleStyle } from './schema';

export interface SubtitleRange {
  /** First and last cue (0-based, inclusive) drawn with `styleId`. */
  readonly fromCue: number;
  readonly toCue: number;
  readonly styleId: string;
}

export interface BuildAssParams {
  readonly canvas: AssCanvas;
  readonly cues: readonly SubtitleCue[];
  readonly styles: Readonly<Record<string, SubtitleStyle>>;
  readonly mainStyleId: string;
  readonly ranges?: readonly SubtitleRange[];
  /** Cue index to the indexes of its key words. */
  readonly emphasis?: Readonly<Record<number, readonly number[]>>;
  readonly resolveFont: FontResolver;
  /** Real text widths for boxes and pills (font metrics); an estimate without it. */
  readonly measure?: TextMeasurer;
}

/** The style that draws a cue: the last range that covers it, else the main one. */
export const styleIdForCue = (
  index: number,
  mainStyleId: string,
  ranges: readonly SubtitleRange[] = [],
): string =>
  [...ranges].reverse().find(range => index >= range.fromCue && index <= range.toCue)?.styleId ??
  mainStyleId;

const dialogue = (
  layer: number,
  start: number,
  end: number,
  styleName: string,
  text: string,
): string => `Dialogue: ${layer},${assTime(start)},${assTime(end)},${styleName},,0,0,0,,${text}`;

/** Pill padding around the active word, in font sizes. */
const PILL_PAD = { x: 0.25, y: 0.1 };

const blockEvents = (
  context: StyleContext,
  canvas: AssCanvas,
  block: TimedBlock,
  emphasized: ReadonlySet<number>,
  measure: TextMeasurer,
): string[] => {
  const { style, fontSize, name } = context;
  const { startMs, endMs } = block;
  const eventMs = endMs - startMs;
  const words: SpanWord[] = block.words.map((word, index) => {
    const next = block.words[index + 1];
    return {
      text: word.text,
      blockIndex: index,
      emphasized: style.emphasis.enabled && emphasized.has(block.firstWordIndex + index),
      relStart: word.startMs - startMs,
      relEnd: (next ? next.startMs : endMs) - startMs,
    };
  });
  const measured: MeasuredWord[] = words.map(word => {
    const rest = restOf(context, word.emphasized);
    return { text: word.text, face: rest.face, scaleX: rest.scaleX, scaleY: rest.scaleY };
  });
  const point = anchorPoint(canvas, style);
  const lines: PlacedLine[] = placeLines({
    canvas,
    style,
    fontSize,
    point,
    words: measured,
    lines: wrapBlock(block.words, context.maxChars, style.chunking.maxLines),
    measure,
  });
  const rotated = style.text.rotation !== 0;
  const origin = rotated ? `\\org(${point.x},${point.y})` : '';
  const shapeRotation = rotated ? `${origin}\\frz${num(-style.text.rotation)}` : '';
  const fade = fadeTag(style, eventMs);
  const place = (at: { x: number; y: number }) => placementTag(style, canvas, at, eventMs);
  const events: string[] = [];
  if (style.box.mode !== 'none')
    for (const rect of boxRects(style, fontSize, lines)) {
      const shape = shapeText({
        rect,
        radius: style.box.radius,
        color: style.box.color,
        opacity: style.box.opacity,
        placement: place,
        rotation: shapeRotation,
        fade: boxFadeTag(style, eventMs),
      });
      events.push(dialogue(0, startMs, endMs, name, shape));
    }
  const shadowOffset = `\\xshad${num(style.shadow.offsetX * fontSize)}\\yshad${num(style.shadow.offsetY * fontSize)}`;
  const blur = style.outline.blur > 0 ? `\\blur${num(style.outline.blur * context.blurScale)}` : '';
  const hasShadow = style.shadow.opacity > 0;
  const mainShadow = hasShadow && style.shadow.blur === 0 ? shadowOffset : '\\xshad0\\yshad0';
  const align = `\\an${lineAlignmentOf(style)}\\q2`;
  const letterCount = words.reduce((sum, word) => sum + word.text.length, 0);
  const perUnit = slidesPerUnit(style);
  lines.forEach(line => {
    const at = { x: line.x, y: line.bottom };
    const letterStart = words
      .slice(0, line.indexes[0])
      .reduce((sum, word) => sum + word.text.length, 0);
    const base = { indexes: line.indexes, letterStart, letterCount };
    for (const only of perUnit ? line.indexes : [undefined]) {
      const placement =
        only === undefined
          ? place(at)
          : unitSlideTag(style, canvas, at, unitDelay(style, only, words.length));
      const head = `${align}${placement}${fade}${origin}`;
      const text = (variant: Variant) =>
        eventText(context, words, { ...base, only }, eventMs, variant);
      if (hasShadow && style.shadow.blur > 0) {
        const shadowBlur = `\\blur${num(style.shadow.blur * context.blurScale)}`;
        events.push(
          dialogue(
            1,
            startMs,
            endMs,
            name,
            `{${head}${shadowOffset}${shadowBlur}}${text({ kind: 'shadow' })}`,
          ),
        );
      }
      events.push(
        dialogue(3, startMs, endMs, name, `{${head}${mainShadow}${blur}}${text({ kind: 'main' })}`),
      );
    }
    line.indexes.forEach((index, position) => {
      const word = words[index];
      const start = startMs + Math.max(0, word.relStart);
      const end = startMs + word.relEnd;
      if (end <= start) return;
      if (style.active.mode === 'underline') {
        const tags = `{${align}\\pos(${at.x},${at.y})${origin}\\xshad0\\yshad0}`;
        const text = eventText(context, words, base, eventMs, {
          kind: 'underline',
          activeIndex: index,
        });
        events.push(dialogue(4, start, end, name, `${tags}${text}`));
      }
      if (style.active.mode === 'pill') {
        const span = line.words[position];
        const height = (fontSize * measured[index].scaleY) / 100;
        const rect = {
          left: span.left - PILL_PAD.x * fontSize,
          top: line.bottom - height - PILL_PAD.y * fontSize,
          width: span.width + 2 * PILL_PAD.x * fontSize,
          height: height + 2 * PILL_PAD.y * fontSize,
        };
        const shape = shapeText({
          rect,
          radius: style.active.boxRadius,
          color: style.active.boxColor,
          opacity: 1,
          placement: corner => `\\pos(${corner.x},${corner.y})`,
          rotation: shapeRotation,
        });
        events.push(dialogue(2, start, end, name, shape));
      }
    });
  });
  return events;
};

/** The whole .ass text. Cues whose style does not burn get no events. */
export const buildAss = (params: BuildAssParams): string => {
  const { canvas, cues, styles, mainStyleId, ranges = [], emphasis = {}, resolveFont } = params;
  const measure = params.measure ?? estimateTextWidth;
  const contexts = new Map<string, StyleContext>();
  const contextOf = (styleId: string): StyleContext | null => {
    const style = styles[styleId] ?? styles[mainStyleId];
    if (!style) return null;
    const known = contexts.get(styleId);
    if (known) return known;
    const created: StyleContext = {
      name: `S${contexts.size}`,
      style,
      face: resolveFont(style.text.font, style.text.weight, style.text.italic),
      emphasisFace: resolveFont(
        style.emphasis.font ?? style.text.font,
        style.emphasis.weight,
        style.text.italic,
      ),
      fontSize: fontSizeOf(canvas, style),
      maxChars: maxCharsPerLine(canvas, style),
      blurScale: Math.min(canvas.width, canvas.height) / 1080,
    };
    contexts.set(styleId, created);
    return created;
  };
  const events: string[] = [];
  cues.forEach((cue, index) => {
    const context = contextOf(styleIdForCue(index, mainStyleId, ranges));
    if (!context || !context.style.burn) return;
    const words = timedWordsOf(cue).map(word => ({
      ...word,
      text: applyTextCase(word.text, context.style.text.textCase),
    }));
    if (words.length === 0) return;
    const blocks = timeBlocks(
      chunkWords(words, context.style, context.maxChars),
      cue,
      context.style.chunking.minDurationMs,
    );
    const marked = new Set(emphasis[index] ?? []);
    for (const block of blocks)
      events.push(...blockEvents(context, canvas, block, marked, measure));
  });
  const styleLines = [...contexts.values()].map(context => styleLine(context, canvas));
  return `${[
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${canvas.width}`,
    `PlayResY: ${canvas.height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    'YCbCr Matrix: None',
    '',
    '[V4+ Styles]',
    STYLE_FORMAT,
    ...styleLines,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    ...events,
  ].join('\n')}\n`;
};

/** Faces an .ass made from these styles needs loaded (render fontsdir, browser fonts). */
export const facesUsed = (
  styles: readonly SubtitleStyle[],
  resolveFont: FontResolver,
): ResolvedFace[] => {
  const faces = new Map<string, ResolvedFace>();
  for (const style of styles) {
    const main = resolveFont(style.text.font, style.text.weight, style.text.italic);
    faces.set(`${main.source}:${main.file}`, main);
    if (style.emphasis.enabled) {
      const emphasis = resolveFont(
        style.emphasis.font ?? style.text.font,
        style.emphasis.weight,
        style.text.italic,
      );
      faces.set(`${emphasis.source}:${emphasis.file}`, emphasis);
    }
  }
  return [...faces.values()];
};
