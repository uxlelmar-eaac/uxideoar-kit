/**
 * The subtitles of a render, resolved when the job is queued (PLAN-SUBTITULOS):
 * the styles it uses, which cues take another style, and the fonts they need.
 * Stored in `render_jobs.captionStyle`, so editing a style later does not
 * change a finished render until it is reapplied.
 */
import {
  captionStyleV1ToV2,
  classicSubtitleStyle,
  isCaptionStyleV1,
  parseSubtitleStyle,
  type SubtitleRange,
  type SubtitleStyle,
  type UserFontFace,
} from '../../../shared/subtitle-style';

export const MAIN_SUBTITLE_STYLE_ID = 'main';

/** A user font as the render needs it: the face, and where its file is stored. */
export interface RenderUserFont extends UserFontFace {
  readonly ownerId: number;
  readonly fileKey: string;
}

export interface RenderSubtitles {
  readonly version: 2;
  readonly mainStyleId: string;
  readonly styles: Readonly<Record<string, SubtitleStyle>>;
  readonly ranges: readonly SubtitleRange[];
  /** Brand kit font family, for styles whose font is «la del kit». */
  readonly kitFontFamily: string | null;
  readonly userFonts: readonly RenderUserFont[];
}

export const subtitlesOfStyle = (
  style: SubtitleStyle,
  extra: Partial<Omit<RenderSubtitles, 'version' | 'mainStyleId'>> = {},
): RenderSubtitles => ({
  version: 2,
  mainStyleId: MAIN_SUBTITLE_STYLE_ID,
  styles: { [MAIN_SUBTITLE_STYLE_ID]: style, ...(extra.styles ?? {}) },
  ranges: extra.ranges ?? [],
  kitFontFamily: extra.kitFontFamily ?? null,
  userFonts: extra.userFonts ?? [],
});

export const classicSubtitles = (): RenderSubtitles =>
  subtitlesOfStyle(classicSubtitleStyle());

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseRanges = (
  value: unknown,
  styles: Record<string, SubtitleStyle>,
): SubtitleRange[] =>
  Array.isArray(value)
    ? value.filter(
        (range): range is SubtitleRange =>
          isRecord(range) &&
          Number.isInteger(range.fromCue) &&
          Number.isInteger(range.toCue) &&
          (range.fromCue as number) >= 0 &&
          (range.toCue as number) >= (range.fromCue as number) &&
          typeof range.styleId === 'string' &&
          range.styleId in styles,
      )
    : [];

const parseUserFonts = (value: unknown): RenderUserFont[] =>
  Array.isArray(value)
    ? value.filter(
        (font): font is RenderUserFont =>
          isRecord(font) &&
          typeof font.id === 'string' &&
          typeof font.family === 'string' &&
          typeof font.fileKey === 'string' &&
          typeof font.weight === 'number' &&
          typeof font.ownerId === 'number',
      )
    : [];

/** Stored JSON back: v2 subtitles, or a first-version caption style converted. */
export const parseRenderSubtitles = (
  value: unknown,
): RenderSubtitles | null => {
  if (!isRecord(value)) return null;
  if (isCaptionStyleV1(value))
    return subtitlesOfStyle(captionStyleV1ToV2(value));
  return parseV2(value);
};

const parseV2 = (value: Record<string, unknown>): RenderSubtitles | null => {
  if (value.version !== 2 || !isRecord(value.styles)) return null;
  const styles: Record<string, SubtitleStyle> = {};
  for (const [id, raw] of Object.entries(value.styles)) {
    const style = parseSubtitleStyle(raw);
    if (style) styles[id] = style;
  }
  const mainStyleId =
    typeof value.mainStyleId === 'string'
      ? value.mainStyleId
      : MAIN_SUBTITLE_STYLE_ID;
  if (!styles[mainStyleId]) return null;
  return {
    version: 2,
    mainStyleId,
    styles,
    ranges: parseRanges(value.ranges, styles),
    kitFontFamily:
      typeof value.kitFontFamily === 'string' ? value.kitFontFamily : null,
    userFonts: parseUserFonts(value.userFonts),
  };
};

export const mainSubtitleStyle = (subtitles: RenderSubtitles): SubtitleStyle =>
  subtitles.styles[subtitles.mainStyleId];

/** True when some cue gets burned: the main style or a range style burns. */
export const subtitlesBurn = (
  subtitles: RenderSubtitles | null | undefined,
): boolean =>
  subtitles === null || subtitles === undefined
    ? true
    : Object.values(subtitles.styles).some(style => style.burn);

/** Same subtitles with burning switched on or off everywhere (social export). */
export const withBurn = (
  subtitles: RenderSubtitles,
  burn: boolean,
): RenderSubtitles => ({
  ...subtitles,
  styles: Object.fromEntries(
    Object.entries(subtitles.styles).map(([id, style]) => [
      id,
      { ...style, burn },
    ]),
  ),
});
