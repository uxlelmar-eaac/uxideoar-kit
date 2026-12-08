/** Where a block goes and how cue words are cut into blocks and lines. */
import type { SubtitleWord } from './cues';
import { AVERAGE_LETTER_WIDTH } from './font-metrics';
import type { SubtitleStyle } from './schema';

export interface AssCanvas {
  readonly width: number;
  readonly height: number;
}

/** Font size at scale 1, as a share of the short side (same as the first caption styles). */
export const FONT_SIZE_RATIO = 0.05;
const MARGIN_X_RATIO = 0.06;
const MARGIN_Y_RATIO = 0.07;

export const fontSizeOf = (canvas: AssCanvas, style: SubtitleStyle): number =>
  Math.max(
    8,
    Math.round(Math.min(canvas.width, canvas.height) * FONT_SIZE_RATIO * style.text.sizeScale),
  );

export const marginsOf = (canvas: AssCanvas) => ({
  x: Math.round(canvas.width * MARGIN_X_RATIO),
  y: Math.round(canvas.height * MARGIN_Y_RATIO),
});

export const maxWidthPx = (canvas: AssCanvas, style: SubtitleStyle): number =>
  Math.round(
    Math.min(
      canvas.width - 2 * marginsOf(canvas).x,
      (canvas.width * style.position.maxWidth) / 100,
    ),
  );

export const maxCharsPerLine = (canvas: AssCanvas, style: SubtitleStyle): number => {
  if (style.chunking.maxCharsPerLine !== null) return style.chunking.maxCharsPerLine;
  const fontSize = fontSizeOf(canvas, style);
  const letter =
    fontSize * (AVERAGE_LETTER_WIDTH * (style.text.scaleX / 100) + style.text.letterSpacing);
  return Math.max(8, Math.min(80, Math.floor(maxWidthPx(canvas, style) / Math.max(1, letter))));
};

/** Numpad alignment: the row from the anchor, the column from the text alignment. */
export const alignmentOf = (style: SubtitleStyle): number => {
  const row = style.position.anchor.split('-')[0];
  const base = row === 'top' ? 7 : row === 'middle' ? 4 : 1;
  const column = style.position.align === 'left' ? 0 : style.position.align === 'center' ? 1 : 2;
  return base + column;
};

/** The point `\pos` takes for the block: anchor, text alignment and offsets. */
export const anchorPoint = (canvas: AssCanvas, style: SubtitleStyle): { x: number; y: number } => {
  const margins = marginsOf(canvas);
  const width = maxWidthPx(canvas, style);
  const [row, column] = style.position.anchor.split('-');
  const left =
    column === 'left'
      ? margins.x
      : column === 'right'
        ? canvas.width - margins.x - width
        : (canvas.width - width) / 2;
  const align = style.position.align;
  const x =
    (align === 'left' ? left : align === 'right' ? left + width : left + width / 2) +
    (canvas.width * style.position.offsetX) / 100;
  const baseY =
    row === 'top' ? margins.y : row === 'middle' ? canvas.height / 2 : canvas.height - margins.y;
  const y = baseY + (canvas.height * style.position.offsetY) / 100;
  return { x: Math.round(x), y: Math.round(y) };
};

const lengthOf = (words: readonly SubtitleWord[]): number =>
  words.reduce((sum, word) => sum + word.text.length, 0) + Math.max(0, words.length - 1);

const endsPhrase = (word: SubtitleWord): boolean => /[.,;:!?…]$/.test(word.text);

/** Cuts the words of a cue into the blocks shown one after another. */
export const chunkWords = (
  words: readonly SubtitleWord[],
  style: SubtitleStyle,
  maxChars: number,
): SubtitleWord[][] => {
  const { mode, count, maxLines, breakOnPause, pauseMs } = style.chunking;
  const blockChars = maxChars * maxLines;
  const blocks: SubtitleWord[][] = [];
  let current: SubtitleWord[] = [];
  const flush = () => {
    if (current.length > 0) blocks.push(current);
    current = [];
  };
  for (const word of words) {
    const previous = current[current.length - 1];
    const paused =
      breakOnPause && previous !== undefined && word.startMs - previous.endMs > pauseMs;
    const full =
      mode === 'word'
        ? current.length >= 1
        : mode === 'count'
          ? current.length >= count
          : mode === 'short'
            ? current.length >= 3 ||
              (current.length >= 2 && lengthOf([...current, word]) > maxChars) ||
              (previous !== undefined && endsPhrase(previous) && current.length >= 1)
            : current.length > 0 && lengthOf([...current, word]) > blockChars;
    if (paused || full) flush();
    current.push(word);
  }
  flush();
  return blocks;
};

/** Index ranges of the lines of a block: greedy by characters, at most maxLines (the last takes the rest). */
export const wrapBlock = (
  words: readonly SubtitleWord[],
  maxChars: number,
  maxLines: number,
): number[][] => {
  const lines: number[][] = [];
  let current: number[] = [];
  let chars = 0;
  words.forEach((word, index) => {
    const extra = (current.length > 0 ? 1 : 0) + word.text.length;
    if (current.length > 0 && chars + extra > maxChars && lines.length < maxLines - 1) {
      lines.push(current);
      current = [];
      chars = 0;
    }
    current.push(index);
    chars += current.length > 1 ? extra : word.text.length;
  });
  if (current.length > 0) lines.push(current);
  return lines;
};

export interface TimedBlock {
  readonly words: SubtitleWord[];
  /** Position of the first word inside the cue (for emphasis indexes). */
  readonly firstWordIndex: number;
  readonly startMs: number;
  readonly endMs: number;
}

/** Block times: from its first word to the next block, never shorter than minDurationMs inside the cue. */
export const timeBlocks = (
  blocks: readonly SubtitleWord[][],
  cue: { readonly startMs: number; readonly endMs: number },
  minDurationMs: number,
): TimedBlock[] => {
  const timed: TimedBlock[] = [];
  let firstWordIndex = 0;
  let previousEnd = cue.startMs;
  blocks.forEach((words, index) => {
    const next = blocks[index + 1];
    const startMs = index === 0 ? cue.startMs : Math.max(words[0].startMs, previousEnd);
    const naturalEnd = next ? next[0].startMs : cue.endMs;
    const endMs = Math.min(cue.endMs, Math.max(naturalEnd, startMs + minDurationMs));
    if (endMs > startMs) timed.push({ words, firstWordIndex, startMs, endMs });
    firstWordIndex += words.length;
    previousEnd = endMs;
  });
  return timed;
};
