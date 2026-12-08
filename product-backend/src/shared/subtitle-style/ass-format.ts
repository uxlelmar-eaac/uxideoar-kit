/** Small ASS text helpers shared by the generator. */
import type { TextCase } from './schema';

const hexPair = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();

/** Opacity 0..1 to the ASS alpha byte (00 opaque, FF clear). */
export const assAlphaByte = (opacity: number): string => hexPair((1 - opacity) * 255);

/** `#rrggbb` to `BBGGRR`. */
const bgr = (hex: string): string => {
  const clean = hex.replace('#', '').toUpperCase();
  return `${clean.slice(4, 6)}${clean.slice(2, 4)}${clean.slice(0, 2)}`;
};

/** Style colour field: `&HAABBGGRR`. */
export const assStyleColor = (hex: string, opacity = 1): string =>
  `&H${assAlphaByte(opacity)}${bgr(hex)}`;

/** Override colour value: `&HBBGGRR&`. */
export const assColor = (hex: string): string => `&H${bgr(hex)}&`;

/** Override alpha value: `&HAA&`. */
export const assAlpha = (opacity: number): string => `&H${assAlphaByte(opacity)}&`;

export const assTime = (ms: number): string => {
  const centis = Math.max(0, Math.round(ms / 10));
  const hours = Math.floor(centis / 360_000);
  const minutes = Math.floor((centis % 360_000) / 6000);
  const seconds = Math.floor((centis % 6000) / 100);
  const rest = centis % 100;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(rest)}`;
};

/** Text libass must not read as tags or line breaks. */
export const escapeAssText = (text: string): string =>
  text.replace(/[{}\\]/g, '').replace(/\n/g, ' ');

const LOCALE = 'es-MX';

export const applyTextCase = (text: string, textCase: TextCase): string => {
  if (textCase === 'upper') return text.toLocaleUpperCase(LOCALE);
  if (textCase === 'lower') return text.toLocaleLowerCase(LOCALE);
  if (textCase === 'title')
    return text
      .toLocaleLowerCase(LOCALE)
      .replace(
        /(^|\s|["'¿¡(])(\p{L})/gu,
        (_match, lead: string, letter: string) => lead + letter.toLocaleUpperCase(LOCALE),
      );
  return text;
};

/** Rounds to 2 decimals and drops trailing zeros, so tags stay short. */
export const num = (value: number): string => String(Math.round(value * 100) / 100);
