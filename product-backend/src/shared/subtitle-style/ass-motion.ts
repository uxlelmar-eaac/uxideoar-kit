/** Enter and exit animations as ASS override tags. Times are relative to the event start. */
import type { AssCanvas } from './ass-layout';
import { num } from './ass-format';
import type { MotionType, SubtitleStyle } from './schema';

/** Look of a span when nothing animates it. */
export interface SpanRest {
  readonly scaleX: number;
  readonly scaleY: number;
  /** ASS angle (counter-clockwise). */
  readonly angle: number;
  readonly blur: number;
  readonly fillAlpha: string;
  readonly outlineAlpha: string;
  readonly shadowAlpha: string;
}

const HIDDEN = '&HFF&';
const t = (from: number, to: number, tags: string): string =>
  `\\t(${Math.round(from)},${Math.max(Math.round(from) + 1, Math.round(to))},${tags})`;
const scale = (sx: number, sy: number): string => `\\fscx${num(sx)}\\fscy${num(sy)}`;
// \\2a too: karaoke draws the words not yet sung with the secondary colour.
const alphas = (rest: SpanRest): string =>
  `\\1a${rest.fillAlpha}\\2a${rest.fillAlpha}\\3a${rest.outlineAlpha}\\4a${rest.shadowAlpha}`;
const hiddenAlphas = `\\1a${HIDDEN}\\2a${HIDDEN}\\3a${HIDDEN}\\4a${HIDDEN}`;

const SLIDES: readonly MotionType[] = ['slide-up', 'slide-down', 'slide-left', 'slide-right'];
export const isSlide = (type: MotionType): boolean => SLIDES.includes(type);

/** A span that waits for its turn: hidden until `delay`, then shown over `duration`. */
const reveal = (rest: SpanRest, delay: number, duration: number): string =>
  delay <= 0 && duration <= 0
    ? ''
    : `${hiddenAlphas}${t(delay, delay + Math.max(1, duration), alphas(rest))}`;

/**
 * Tags at the start of one span for the enter animation. `delay` is when this
 * span starts (0 for whole-block animations); `perUnit` hides the span until then.
 */
export const enterSpanTags = (
  style: SubtitleStyle,
  rest: SpanRest,
  delay: number,
  perUnit: boolean,
): string => {
  const { type, durationMs: d } = style.enter;
  if (type === 'none' || d <= 0) return '';
  const sx = rest.scaleX;
  const sy = rest.scaleY;
  const wait = perUnit ? reveal(rest, delay, type === 'fade' ? d : 1) : '';
  switch (type) {
    case 'fade':
      return perUnit ? wait : '';
    case 'typewriter':
      return reveal(rest, delay, 1);
    case 'pop':
      return `${wait}${scale(sx * 0.5, sy * 0.5)}${t(delay, delay + d * 0.7, scale(sx * 1.12, sy * 1.12))}${t(delay + d * 0.7, delay + d, scale(sx, sy))}`;
    case 'zoom':
      return `${wait}${scale(0, 0)}${t(delay, delay + d, scale(sx, sy))}`;
    case 'bounce':
      return `${wait}${scale(sx * 0.8, sy * 1.3)}${t(delay, delay + d * 0.4, scale(sx * 1.1, sy * 0.85))}${t(delay + d * 0.4, delay + d * 0.7, scale(sx * 0.96, sy * 1.08))}${t(delay + d * 0.7, delay + d, scale(sx, sy))}`;
    case 'blur':
      return `${wait}\\blur${num(rest.blur + 12)}${t(delay, delay + d, `\\blur${num(rest.blur)}`)}`;
    case 'wave':
      return `${t(delay, delay + d / 2, scale(sx * 1.1, sy * 1.35))}${t(delay + d / 2, delay + d, scale(sx, sy))}`;
    case 'spin':
      return `${wait}\\frz${num(rest.angle + 90)}${t(delay, delay + d, `\\frz${num(rest.angle)}`)}`;
    default:
      // Slides move with \move (the block, or one event per word); the span fades in with it.
      return perUnit ? reveal(rest, delay, d) : '';
  }
};

/** Tags at the start of every span for the exit animation, which ends with the event. */
export const exitSpanTags = (style: SubtitleStyle, rest: SpanRest, eventMs: number): string => {
  const { type, durationMs } = style.exit;
  const d = Math.min(durationMs, eventMs);
  if (type === 'none' || d <= 0) return '';
  const from = eventMs - d;
  switch (type) {
    case 'pop':
    case 'zoom':
    case 'bounce':
      return t(from, eventMs, scale(0, 0));
    case 'blur':
      return t(from, eventMs, `\\blur${num(rest.blur + 12)}`);
    case 'spin':
      return t(from, eventMs, `\\frz${num(rest.angle - 90)}`);
    case 'wave':
      return t(from, eventMs, scale(rest.scaleX * 1.1, rest.scaleY * 1.35));
    default:
      return '';
  }
};

/** `\fad` for the block: fades in and out, plus the fade that goes with blur, spin and slides. */
export const fadeTag = (style: SubtitleStyle, eventMs: number): string => {
  const enter = style.enter;
  const exit = style.exit;
  const fadesIn =
    enter.unit === 'block' && ['fade', 'blur', 'spin', ...SLIDES].includes(enter.type)
      ? enter.durationMs
      : 0;
  const fadesOut =
    exit.type === 'none' || exit.type === 'pop' || exit.type === 'zoom' ? 0 : exit.durationMs;
  const half = Math.floor(eventMs / 2);
  const fadeIn = Math.min(fadesIn, half);
  const fadeOut = Math.min(fadesOut, half);
  return fadeIn > 0 || fadeOut > 0 ? `\\fad(${fadeIn},${fadeOut})` : '';
};

/** The box under a word-by-word entrance fades in with the first word, never waits empty. */
export const boxFadeTag = (style: SubtitleStyle, eventMs: number): string =>
  style.enter.unit === 'block' || style.enter.type === 'none'
    ? fadeTag(style, eventMs)
    : fadeTag({ ...style, enter: { ...style.enter, unit: 'block', type: 'fade' } }, eventMs);

const slideOffset = (type: MotionType, canvas: AssCanvas): { dx: number; dy: number } => {
  const dy = Math.round(canvas.height * 0.06);
  const dx = Math.round(canvas.width * 0.08);
  if (type === 'slide-up') return { dx: 0, dy };
  if (type === 'slide-down') return { dx: 0, dy: -dy };
  if (type === 'slide-left') return { dx, dy: 0 };
  if (type === 'slide-right') return { dx: -dx, dy: 0 };
  return { dx: 0, dy: 0 };
};

/** `\pos`, or `\move` when the block slides in (or out, when it does not slide in). */
export const placementTag = (
  style: SubtitleStyle,
  canvas: AssCanvas,
  point: { x: number; y: number },
  eventMs: number,
): string => {
  const { x, y } = point;
  if (isSlide(style.enter.type) && style.enter.unit === 'block' && style.enter.durationMs > 0) {
    const { dx, dy } = slideOffset(style.enter.type, canvas);
    return `\\move(${x + dx},${y + dy},${x},${y},0,${Math.min(style.enter.durationMs, eventMs)})`;
  }
  if (isSlide(style.exit.type) && style.exit.durationMs > 0) {
    const { dx, dy } = slideOffset(style.exit.type, canvas);
    const d = Math.min(style.exit.durationMs, eventMs);
    return `\\move(${x},${y},${x - dx},${y - dy},${eventMs - d},${eventMs})`;
  }
  return `\\pos(${x},${y})`;
};

/** `\\move` of one word that slides in on its own, from `delay` for the enter duration. */
export const unitSlideTag = (
  style: SubtitleStyle,
  canvas: AssCanvas,
  point: { x: number; y: number },
  delay: number,
): string => {
  const { dx, dy } = slideOffset(style.enter.type, canvas);
  const from = Math.max(0, Math.round(delay));
  const to = from + Math.max(1, style.enter.durationMs);
  return `\\move(${point.x + dx},${point.y + dy},${point.x},${point.y},${from},${to})`;
};

/** True when words slide in one by one (letters slide by word). */
export const slidesPerUnit = (style: SubtitleStyle): boolean =>
  isSlide(style.enter.type) && style.enter.unit !== 'block' && style.enter.durationMs > 0;

/** When the n-th of `count` units starts: the stagger, or spread over the duration when it is 0. */
export const unitDelay = (style: SubtitleStyle, index: number, count: number): number => {
  const { staggerMs, durationMs } = style.enter;
  if (staggerMs > 0) return index * staggerMs;
  return count <= 1 ? 0 : Math.round((index * durationMs) / count);
};
