/** User fonts for subtitles (PLAN-SUBTITULOS «Fuentes propias»). */
export const SUBTITLE_FONT_MAX_BYTES = 5 * 1024 * 1024;
export const SUBTITLE_FONT_EXTENSIONS = ['ttf', 'otf'] as const;
/** Spanish needs these to be drawn by the font itself (not by the fallback). */
export const REQUIRED_GLYPHS = 'áéíóúñÁÉÍÓÚÑü¿¡';

export class SubtitleFontError extends Error {}

/** TrueType (00010000 or 'true') or OpenType CFF ('OTTO'). */
export const fontExtensionOf = (data: Buffer): 'ttf' | 'otf' | null => {
  if (data.length < 4) return null;
  const tag = data.subarray(0, 4);
  if (
    tag.equals(Buffer.from([0, 1, 0, 0])) ||
    tag.toString('latin1') === 'true'
  )
    return 'ttf';
  if (tag.toString('latin1') === 'OTTO') return 'otf';
  return null;
};

/** Faces read from a file: family as the .ass names it, CSS weight and italic. */
export interface FontFaceInfo {
  readonly family: string;
  readonly weight: number;
  readonly italic: boolean;
}

const cleanFamily = (value: string | null | undefined): string =>
  [...(value ?? '')]
    .filter(char => char.charCodeAt(0) >= 32 && !',;{}\\'.includes(char))
    .join('')
    .trim()
    .slice(0, 80);

export const faceInfoOf = (font: {
  familyName: string;
  subfamilyName: string;
  italicAngle: number;
  'OS/2'?: { usWeightClass?: number; fsSelection?: { italic?: boolean } };
}): FontFaceInfo => {
  const family = cleanFamily(font.familyName);
  if (!family)
    throw new SubtitleFontError('La fuente no tiene nombre de familia.');
  const rawWeight =
    font['OS/2']?.usWeightClass ??
    (/bold/i.test(font.subfamilyName) ? 700 : 400);
  const weight = Math.min(
    900,
    Math.max(100, Math.round(rawWeight / 100) * 100),
  );
  const italic =
    Boolean(font['OS/2']?.fsSelection?.italic) ||
    font.italicAngle !== 0 ||
    /italic|oblique/i.test(font.subfamilyName);
  return { family, weight, italic };
};

export const missingGlyphs = (
  hasGlyph: (codePoint: number) => boolean,
): string[] =>
  [...REQUIRED_GLYPHS].filter(char => !hasGlyph(char.codePointAt(0)!));
