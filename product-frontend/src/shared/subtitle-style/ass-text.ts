/** Style lines and the text of one line event: per-word state, motion and active-word tags. */
import { assAlpha, assColor, assStyleColor, escapeAssText, num } from './ass-format';
import { alignmentOf, marginsOf, type AssCanvas } from './ass-layout';
import { enterSpanTags, exitSpanTags, slidesPerUnit, unitDelay, type SpanRest } from './ass-motion';
import { assWeight, type ResolvedFace } from './fonts';
import type { SubtitleStyle } from './schema';

export const STYLE_FORMAT =
  'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding';

export interface StyleContext {
  readonly name: string;
  readonly style: SubtitleStyle;
  readonly face: ResolvedFace;
  readonly emphasisFace: ResolvedFace;
  readonly fontSize: number;
  readonly maxChars: number;
  readonly blurScale: number;
}

const flag = (value: boolean): number => (value ? -1 : 0);

/** Boxes and pills are drawn shapes, so the text always uses a plain outline (BorderStyle 1). */
export const styleLine = (context: StyleContext, canvas: AssCanvas): string => {
  const { name, style, face, fontSize } = context;
  const margins = marginsOf(canvas);
  const karaoke = style.active.mode === 'karaoke';
  const primary = karaoke
    ? assStyleColor(style.active.color, style.fill.opacity)
    : assStyleColor(style.fill.color, style.fill.opacity);
  const fields = [
    face.family,
    fontSize,
    primary,
    assStyleColor(style.fill.color, style.fill.opacity),
    assStyleColor(style.outline.color, style.outline.opacity),
    assStyleColor(style.shadow.color, style.shadow.opacity),
    assWeight(face),
    flag(style.text.italic),
    flag(style.text.underline),
    flag(style.text.strike),
    num(style.text.scaleX),
    num(style.text.scaleY),
    num(style.text.letterSpacing * fontSize),
    num(-style.text.rotation),
    1,
    num(style.outline.width * fontSize),
    0,
    alignmentOf(style),
    margins.x,
    margins.x,
    margins.y,
    1,
  ];
  return `Style: ${name},${fields.join(',')}`;
};

export type Variant =
  | { readonly kind: 'main' }
  | { readonly kind: 'shadow' }
  | { readonly kind: 'underline'; readonly activeIndex: number };

export interface SpanWord {
  readonly text: string;
  readonly blockIndex: number;
  readonly emphasized: boolean;
  readonly relStart: number;
  readonly relEnd: number;
}

type Rest = SpanRest & { color: string; face: ResolvedFace };

export const restOf = (context: StyleContext, emphasized: boolean): Rest => {
  const { style } = context;
  const factor = emphasized ? style.emphasis.scale : 1;
  return {
    scaleX: style.text.scaleX * factor,
    scaleY: style.text.scaleY * factor,
    angle: -style.text.rotation,
    blur: style.outline.blur * context.blurScale,
    fillAlpha: assAlpha(style.fill.opacity),
    outlineAlpha: assAlpha(style.outline.opacity),
    shadowAlpha: assAlpha(style.shadow.opacity),
    color: emphasized ? style.emphasis.color : style.fill.color,
    face: emphasized ? context.emphasisFace : context.face,
  };
};

const CLEAR = '&HFF&';
const NEAR_CLEAR = '&HFE&';
/** Every alpha, \\2a included (karaoke draws unsung words with the secondary colour). */
const HIDDEN = `\\1a${CLEAR}\\2a${CLEAR}\\3a${CLEAR}\\4a${CLEAR}`;

export interface LineText {
  /** Block indexes of the words on the line. */
  readonly indexes: readonly number[];
  /** Letters of the block before this line (letter animations count across lines). */
  readonly letterStart: number;
  readonly letterCount: number;
  /** Only this word shows (a word that slides in on its own event). */
  readonly only?: number;
}

/** Karaoke fill: a silent lead-in for the first word of the event, then one `\\kf` per word. */
const karaokeTagOf = (word: SpanWord, first: boolean): string => {
  const lead = first ? Math.max(0, Math.round(word.relStart / 10)) : 0;
  const duration = Math.max(1, Math.round((word.relEnd - Math.max(0, word.relStart)) / 10));
  return lead > 0 ? `\\k${lead}}{\\kf${duration}` : `\\kf${duration}`;
};

const activeSpanTags = (context: StyleContext, word: SpanWord, rest: Rest): string => {
  const { active } = context.style;
  const from = Math.max(0, word.relStart);
  const to = word.relEnd;
  const tr = active.transitionMs;
  const t = (a: number, b: number, tags: string) =>
    `\\t(${Math.round(a)},${Math.max(Math.round(a) + 1, Math.round(b))},${tags})`;
  if (active.mode === 'color')
    return `${t(from, from + tr, `\\1c${assColor(active.color)}`)}${t(to, to + tr, `\\1c${assColor(rest.color)}`)}`;
  if (active.mode === 'color-scale') {
    const big = `\\fscx${num(rest.scaleX * active.scale)}\\fscy${num(rest.scaleY * active.scale)}`;
    const back = `\\1c${assColor(rest.color)}\\fscx${num(rest.scaleX)}\\fscy${num(rest.scaleY)}`;
    return `${t(from, from + tr, `\\1c${assColor(active.color)}${big}`)}${t(to, to + tr, back)}`;
  }
  if (active.mode === 'spoken' && from > 0)
    return `${HIDDEN}${t(from, from + Math.max(1, tr), `\\1a${rest.fillAlpha}\\2a${rest.fillAlpha}\\3a${rest.outlineAlpha}\\4a${rest.shadowAlpha}`)}`;
  return '';
};

/** The text of one line event: every word with its own state, motion and active-word tags. */
export const eventText = (
  context: StyleContext,
  words: readonly SpanWord[],
  line: LineText,
  eventMs: number,
  variant: Variant,
): string => {
  const { style, fontSize } = context;
  const active = style.active;
  const enter = style.enter;
  const unit = slidesPerUnit(style)
    ? 'word'
    : enter.type === 'typewriter' && enter.unit === 'block'
      ? 'letter'
      : enter.unit;
  let letterIndex = line.letterStart;
  const spanOf = (word: SpanWord, position: number): string => {
    const rest = restOf(context, word.emphasized);
    const karaoke = active.mode === 'karaoke' && variant.kind === 'main';
    const state =
      `\\fn${rest.face.family}\\b${assWeight(rest.face)}\\fs${fontSize}` +
      (karaoke
        ? `\\1c${assColor(active.color)}\\2c${assColor(rest.color)}`
        : `\\1c${assColor(rest.color)}`) +
      `\\fscx${num(rest.scaleX)}\\fscy${num(rest.scaleY)}`;
    const text = escapeAssText(word.text);
    const exit = exitSpanTags(style, rest, eventMs);
    const karaokeTag = karaoke ? karaokeTagOf(word, position === 0) : '';
    if (line.only !== undefined && word.blockIndex !== line.only) {
      // Kept for the layout and the karaoke clock, never drawn.
      const scaling = active.mode === 'color-scale' ? activeSpanTags(context, word, rest) : '';
      return `{${state}${HIDDEN}${exit}${scaling}${karaokeTag}}${text}`;
    }
    if (variant.kind === 'shadow')
      return `{${state}\\1a${NEAR_CLEAR}\\3a${CLEAR}\\4a${rest.shadowAlpha}}${text}`;
    if (variant.kind === 'underline') {
      const isActive = variant.activeIndex === word.blockIndex;
      const look = isActive
        ? `\\1c${assColor(active.color)}\\1a&H00&\\3a${rest.outlineAlpha}\\u1`
        : `\\1a${CLEAR}\\3a${CLEAR}`;
      return `{${state}${look}\\4a${CLEAR}}${text}`;
    }
    const shadowOnOwnLayer = style.shadow.blur > 0;
    const alpha = `\\1a${rest.fillAlpha}\\2a${rest.fillAlpha}\\3a${rest.outlineAlpha}\\4a${shadowOnOwnLayer ? CLEAR : rest.shadowAlpha}`;
    const activeTags = activeSpanTags(context, word, rest);
    if (unit === 'letter' && enter.type !== 'none') {
      return [...word.text]
        .map((letter, index) => {
          const delay = unitDelay(style, letterIndex++, line.letterCount);
          const head = index === 0 ? `${state}${alpha}` : '';
          const tags = `${head}${enterSpanTags(style, rest, delay, true)}${exit}${index === 0 ? activeTags : ''}`;
          return `{${tags}}${escapeAssText(letter)}`;
        })
        .join('');
    }
    const delay = unit === 'word' ? unitDelay(style, word.blockIndex, words.length) : 0;
    return `{${state}${alpha}${enterSpanTags(style, rest, delay, unit === 'word')}${exit}${activeTags}${karaokeTag}}${text}`;
  };
  // The gap between words must not carry the active word's underline.
  const gap = variant.kind === 'underline' ? `{\\u0\\1a${CLEAR}} ` : ' ';
  return line.indexes.map((index, position) => spanOf(words[index], position)).join(gap);
};
