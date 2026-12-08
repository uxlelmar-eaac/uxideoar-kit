import { WORDS_PER_MINUTE, countWords } from '../../render/domain/script-draft';
import type { AudioEngine } from './audio-track';

/**
 * Narrator marks inside a block: `[pausa 1s]` / `[pausa 400ms]` for a silence
 * and `*palabra*` for stress. Each engine gets what it understands.
 */

const PAUSE_PATTERN = /\[pausa\s+(\d+(?:[.,]\d+)?)\s*(ms|s)?\]/gi;
const EMPHASIS_PATTERN = /\*([^*\n]+)\*/g;
/** ElevenLabs ignores breaks longer than this. */
export const MAX_PAUSE_SECONDS = 3;
const MIN_PAUSE_SECONDS = 0.1;

const pauseSeconds = (amount: string, unit: string | undefined): number => {
  const value = Number(amount.replace(',', '.'));
  const seconds = unit?.toLowerCase() === 'ms' ? value / 1000 : value;
  return Math.min(MAX_PAUSE_SECONDS, Math.max(MIN_PAUSE_SECONDS, seconds));
};

const tidy = (text: string): string =>
  text
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim();

/** What the listener hears, without marks: captions, word counts and previews read this. */
export function plainNarration(text: string): string {
  return tidy(text.replace(PAUSE_PATTERN, ' ').replace(EMPHASIS_PATTERN, '$1'));
}

/** Total silence the marks ask for, in milliseconds. */
export function pauseMs(text: string): number {
  let total = 0;
  for (const match of text.matchAll(PAUSE_PATTERN)) total += pauseSeconds(match[1], match[2]) * 1000;
  return Math.round(total);
}

/**
 * ElevenLabs reads `<break time="1.2s" />` and stresses words in capitals;
 * edge-tts escapes SSML, so a pause becomes an ellipsis and stress is dropped.
 */
export function narrationForEngine(text: string, engine: AudioEngine): string {
  if (engine === 'elevenlabs') {
    return tidy(
      text
        .replace(PAUSE_PATTERN, (_match, amount: string, unit?: string) => ` <break time="${pauseSeconds(amount, unit).toFixed(1)}s" /> `)
        .replace(EMPHASIS_PATTERN, (_match, word: string) => word.toLocaleUpperCase('es')),
    );
  }
  return tidy(text.replace(PAUSE_PATTERN, ' … ').replace(EMPHASIS_PATTERN, '$1'));
}

/** Read length before any take exists, at the workshop's reading speed. */
export function estimateNarrationMs(text: string, speed = 1): number {
  const words = countWords(plainNarration(text));
  const minutes = words / (WORDS_PER_MINUTE * Math.max(0.5, speed));
  return Math.round(minutes * 60_000) + pauseMs(text);
}

/** edge-tts wants signed percentages and hertz (`+10%`, `-5Hz`). */
export function edgeProsody(speed: number, pitchHz: number): { rate: string; pitch: string } {
  const percent = Math.round((speed - 1) * 100);
  const sign = (value: number) => (value >= 0 ? `+${value}` : String(value));
  return { rate: `${sign(percent)}%`, pitch: `${sign(Math.round(pitchHz))}Hz` };
}
