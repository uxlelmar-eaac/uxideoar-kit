/** Cues and timed words: from SubRip text, and words spread over a cue when there are no timings. */

export interface SubtitleWord {
  readonly text: string;
  readonly startMs: number;
  readonly endMs: number;
}

export interface SubtitleCue {
  readonly startMs: number;
  readonly endMs: number;
  readonly text: string;
  /** Word timings from the narration; null spreads the cue time over its words. */
  readonly words?: readonly SubtitleWord[] | null;
}

const SRT_TIME = /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;

export const parseSrtTimeMs = (value: string): number => {
  const match = SRT_TIME.exec(value);
  if (!match) return 0;
  const [, h, m, s, ms] = match;
  return ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms.padEnd(3, '0'));
};

export const formatSrtTime = (ms: number): string => {
  const total = Math.max(0, Math.round(ms));
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  return `${pad(Math.floor(total / 3_600_000))}:${pad(Math.floor((total % 3_600_000) / 60_000))}:${pad(
    Math.floor((total % 60_000) / 1000),
  )},${pad(total % 1000, 3)}`;
};

/** Strips `{\an8}` style tags and HTML-ish tags a SubRip line may carry. */
const plainText = (value: string): string =>
  value
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const cuesFromSrt = (srt: string): SubtitleCue[] =>
  srt
    .replace(/\r/g, '')
    .split(/\n{2,}/)
    .map(block => block.split('\n'))
    .filter(lines => lines.some(line => line.includes('-->')))
    .map(lines => {
      const timeIndex = lines.findIndex(line => line.includes('-->'));
      const [rawStart, rawEnd] = lines[timeIndex].split('-->');
      return {
        startMs: parseSrtTimeMs(rawStart),
        endMs: parseSrtTimeMs(rawEnd),
        text: plainText(lines.slice(timeIndex + 1).join(' ')),
      };
    })
    .filter(cue => cue.text.length > 0 && cue.endMs > cue.startMs);

export const cuesToSrt = (cues: readonly SubtitleCue[]): string =>
  cues
    .map(
      (cue, index) =>
        `${index + 1}\n${formatSrtTime(cue.startMs)} --> ${formatSrtTime(cue.endMs)}\n${cue.text}\n`,
    )
    .join('\n');

export const splitWords = (text: string): string[] =>
  text.split(/\s+/).filter(word => word.length > 0);

/** Each word gets a share of the cue time by its length (plus one for the gap). */
export const spreadWords = (cue: SubtitleCue): SubtitleWord[] => {
  const words = splitWords(cue.text);
  if (words.length === 0) return [];
  const weights = words.map(word => word.length + 1);
  const total = weights.reduce((sum, value) => sum + value, 0);
  const span = Math.max(1, cue.endMs - cue.startMs);
  let cursor = cue.startMs;
  return words.map((text, index) => {
    const startMs = Math.round(cursor);
    cursor += (span * weights[index]) / total;
    const endMs = index === words.length - 1 ? cue.endMs : Math.round(cursor);
    return { text, startMs, endMs };
  });
};

/**
 * The words of a cue with their timings. Real timings are kept only when the
 * edited text still has the same words; otherwise the cue time is spread.
 */
export const timedWordsOf = (cue: SubtitleCue): SubtitleWord[] => {
  const textWords = splitWords(cue.text);
  const timed = cue.words ?? null;
  if (timed && timed.length === textWords.length) {
    return timed.map((word, index) => ({ ...word, text: textWords[index] }));
  }
  return spreadWords(cue);
};

/** Gives each cue the narration words that fall inside it (by their middle). */
export const attachWords = (
  cues: readonly SubtitleCue[],
  words: readonly SubtitleWord[] | null | undefined,
): SubtitleCue[] => {
  if (!words || words.length === 0) return cues.map(cue => ({ ...cue, words: null }));
  return cues.map(cue => ({
    ...cue,
    words: words.filter(word => {
      const middle = (word.startMs + word.endMs) / 2;
      return middle >= cue.startMs && middle < cue.endMs;
    }),
  }));
};

/** Moves cues and words: keeps what falls in [fromMs, toMs) and adds `offsetMs`. */
export const shiftCues = (
  cues: readonly SubtitleCue[],
  range: { readonly startMs: number; readonly endMs: number } | null,
  offsetMs: number,
): SubtitleCue[] => {
  const move = (ms: number) =>
    (range ? Math.max(ms, range.startMs) - range.startMs : ms) + offsetMs;
  return cues
    .filter(cue => !range || (cue.endMs > range.startMs && cue.startMs < range.endMs))
    .map(cue => ({
      text: cue.text,
      startMs: move(cue.startMs),
      endMs: move(range ? Math.min(cue.endMs, range.endMs) : cue.endMs),
      words: cue.words
        ? cue.words
            .filter(word => !range || (word.endMs > range.startMs && word.startMs < range.endMs))
            .map(word => ({
              text: word.text,
              startMs: move(word.startMs),
              endMs: move(range ? Math.min(word.endMs, range.endMs) : word.endMs),
            }))
        : null,
    }));
};
