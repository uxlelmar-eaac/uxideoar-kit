import { z } from 'zod';

/**
 * Word timings: what each engine reports for a take, the takes laid out on the
 * track timeline, and the subtitles cut from them.
 */

const wordSchema = z.object({
  text: z.string().min(1).max(80),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  /** Last word of a cue the user wrote: cues then break only there. */
  cueEnd: z.boolean().optional(),
});
export type CaptionWord = z.infer<typeof wordSchema>;

const MAX_WORDS = 6_000;
const CUE_MAX_WORDS = 7;
const CUE_MAX_MS = 3_200;

export function parseCaptionWords(value: unknown): CaptionWord[] {
  const parsed = z.array(wordSchema).max(MAX_WORDS).safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** Markup that reached the provider (`<break time="1s" />`) is not a spoken word. */
const isSpoken = (token: string): boolean =>
  !/[<>]|^time=|^\/$/.test(token) && /[\p{L}\p{N}]/u.test(token);

/** ElevenLabs `alignment`: one start and end per character, grouped back into words. */
export function wordsFromCharacters(
  characters: readonly string[],
  startSeconds: readonly number[],
  endSeconds: readonly number[],
): CaptionWord[] {
  const words: CaptionWord[] = [];
  let text = '';
  let start = 0;
  let end = 0;
  const push = () => {
    if (text && isSpoken(text))
      words.push({
        text,
        startMs: Math.round(start * 1000),
        endMs: Math.round(end * 1000),
      });
    text = '';
  };
  characters.forEach((character, index) => {
    if (/\s/.test(character)) {
      push();
      return;
    }
    if (!text) start = startSeconds[index] ?? end;
    text += character;
    end = endSeconds[index] ?? start;
  });
  push();
  return words;
}

const cueTime = (value: string): number => {
  const match = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(value.trim());
  if (!match) return 0;
  const [, hours = '0', minutes, seconds, fraction] = match;
  return (
    (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000 +
    Math.round(Number(`0.${fraction}`) * 1000)
  );
};

/**
 * edge-tts `--write-subtitles` (SRT or VTT, a word or a sentence per cue):
 * each cue's time is shared among its words by length.
 */
export function wordsFromSubtitles(
  content: string,
  keepCues = false,
): CaptionWord[] {
  const words: CaptionWord[] = [];
  for (const chunk of content.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = chunk.split('\n').filter(Boolean);
    const timing = lines.findIndex(line => line.includes('-->'));
    if (timing < 0) continue;
    const [from, to] = lines[timing].split('-->');
    const startMs = cueTime(from);
    const endMs = Math.max(startMs, cueTime(to));
    const tokens = lines
      .slice(timing + 1)
      .join(' ')
      .split(/\s+/)
      .filter(isSpoken);
    const letters = tokens.reduce((sum, token) => sum + token.length, 0) || 1;
    let cursor = startMs;
    for (const token of tokens) {
      const span = ((endMs - startMs) * token.length) / letters;
      words.push({
        text: token,
        startMs: Math.round(cursor),
        endMs: Math.round(cursor + span),
      });
      cursor += span;
    }
    const last = words.at(-1);
    if (keepCues && tokens.length > 0 && last)
      words[words.length - 1] = { ...last, cueEnd: true };
  }
  // edge-tts sentences may overlap by a few ms: a word ends where the next begins.
  return words.map((word, index) => {
    const next = words[index + 1];
    return next && next.startMs < word.endMs
      ? { ...word, endMs: Math.max(word.startMs, next.startMs) }
      : word;
  });
}

/**
 * Estimated timings when the engine reports none (local cloned voices): the take's
 * length shared among its words by length, so the track still gets subtitles.
 */
export function wordsSpreadOver(
  text: string,
  durationMs: number,
): CaptionWord[] {
  const tokens = text.split(/\s+/).filter(isSpoken);
  const letters = tokens.reduce((sum, token) => sum + token.length, 0) || 1;
  let cursor = 0;
  return tokens.map(token => {
    const span = (Math.max(0, durationMs) * token.length) / letters;
    const word = {
      text: token.slice(0, 80),
      startMs: Math.round(cursor),
      endMs: Math.round(cursor + span),
    };
    cursor += span;
    return word;
  });
}

export interface TimelineEntry {
  blockId: string;
  startMs: number;
  durationMs: number;
  /** The chosen take, or null while the block is only estimated. */
  takeId: string | null;
}

/** Blocks back to back with `gapMs` of silence; blocks without a take use their estimate. */
export function buildTimeline(
  blocks: ReadonlyArray<{ id: string }>,
  chosen: ReadonlyMap<string, { id: string; durationMs: number }>,
  gapMs: number,
  estimateMs: (blockId: string) => number,
): TimelineEntry[] {
  let cursor = 0;
  return blocks.map((block, index) => {
    const take = chosen.get(block.id);
    const durationMs = take?.durationMs ?? estimateMs(block.id);
    const entry = {
      blockId: block.id,
      startMs: cursor,
      durationMs,
      takeId: take?.id ?? null,
    };
    cursor += durationMs + (index < blocks.length - 1 ? gapMs : 0);
    return entry;
  });
}

export const timelineLengthMs = (
  timeline: readonly TimelineEntry[],
): number => {
  const last = timeline.at(-1);
  return last ? last.startMs + last.durationMs : 0;
};

/** Every take's words moved to where its block starts on the track. */
export function trackCaptions(
  timeline: readonly TimelineEntry[],
  wordsByTake: ReadonlyMap<string, readonly CaptionWord[]>,
): CaptionWord[] {
  return timeline.flatMap(entry =>
    entry.takeId === null
      ? []
      : (wordsByTake.get(entry.takeId) ?? []).map(word => ({
          text: word.text,
          startMs: entry.startMs + Math.min(word.startMs, entry.durationMs),
          endMs: entry.startMs + Math.min(word.endMs, entry.durationMs),
        })),
  );
}

/** Short cues: a few words, cut at sentence ends and never longer than `CUE_MAX_MS`. */
export function captionCues(
  words: readonly CaptionWord[],
): Array<{ startMs: number; endMs: number; text: string }> {
  const cues: Array<{ startMs: number; endMs: number; text: string }> = [];
  let current: CaptionWord[] = [];
  const close = () => {
    if (current.length === 0) return;
    cues.push({
      startMs: current[0].startMs,
      endMs: current.at(-1)!.endMs,
      text: current.map(word => word.text).join(' '),
    });
    current = [];
  };
  // Cues the user wrote keep their own breaks; otherwise length and punctuation decide.
  const ownCues = words.some(word => word.cueEnd);
  const endsSentence = (word?: CaptionWord) =>
    Boolean(word && /[.!?…]$/.test(word.text));
  words.forEach((word, index) => {
    if (ownCues) {
      current.push(word);
      if (word.cueEnd) close();
      return;
    }
    if (current.length > 0 && word.endMs - current[0].startMs > CUE_MAX_MS)
      close();
    current.push(word);
    // The sentence's last word stays with its cue rather than flashing alone.
    const full =
      current.length >= CUE_MAX_WORDS && !endsSentence(words[index + 1]);
    if (full || endsSentence(word)) close();
  });
  close();
  return cues;
}

const srtTime = (ms: number): string => {
  const total = Math.max(0, Math.round(ms));
  const pad = (value: number, size = 2) => String(value).padStart(size, '0');
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(total % 1000, 3)}`;
};

/** SubRip file; `offsetMs` shifts every cue. */
export function captionsToSrt(
  words: readonly CaptionWord[],
  offsetMs = 0,
): string {
  const cues = captionCues(words).map(cue => ({
    ...cue,
    startMs: cue.startMs + offsetMs,
    endMs: cue.endMs + offsetMs,
  }));
  return `${cues.map((cue, index) => `${index + 1}\n${srtTime(cue.startMs)} --> ${srtTime(cue.endMs)}\n${cue.text}\n`).join('\n')}\n`;
}
