/**
 * Finishing options of a render: export quality, burned caption style, brand
 * (logo, intro, outro), cover and the stretch of the video that is delivered.
 * All of them are optional, so a job without them renders exactly as before.
 */
import { z } from 'zod';

export const QUALITY_HEIGHTS = [480, 720, 1080, 1440] as const;
export const QUALITY_FPS = [24, 30, 60] as const;
/** x264 constant rate factor: lower is sharper and heavier. */
export const QUALITY_CRF_MIN = 16;
export const QUALITY_CRF_MAX = 32;
export const DEFAULT_CRF = 23;
export const DEFAULT_FPS = 30;

export interface RenderQuality {
  /** Output height; null keeps the template frame. */
  readonly height: number | null;
  readonly fps: number;
  readonly crf: number;
}

export const CAPTION_FONTS = ['sans', 'serif', 'mono'] as const;
export const CAPTION_POSITIONS = ['top', 'middle', 'bottom'] as const;
export type CaptionPosition = (typeof CAPTION_POSITIONS)[number];

export interface CaptionStyle {
  /** False delivers the subtitles file but burns nothing. */
  readonly burn: boolean;
  readonly font: (typeof CAPTION_FONTS)[number];
  /** Multiplies the template font size. */
  readonly sizeScale: number;
  readonly position: CaptionPosition;
  /** `#rrggbb`. */
  readonly color: string;
  /** Colour a word takes while it is spoken (needs word timings). */
  readonly highlightColor: string;
  /** Word-by-word highlight. Without word timings the cue is plain. */
  readonly highlight: boolean;
  /** Opaque box behind the text instead of an outline. */
  readonly box: boolean;
  readonly uppercase: boolean;
}

export const LOGO_POSITIONS = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
] as const;
export type LogoPosition = (typeof LOGO_POSITIONS)[number];

export interface RenderBrand {
  readonly logoAssetId: number | null;
  readonly logoPosition: LogoPosition;
  readonly logoOpacity: number;
  /** Logo width as a fraction of the video width. */
  readonly logoScale: number;
  readonly introAssetId: number | null;
  readonly outroAssetId: number | null;
  /** Brand colours `#rrggbb`: the cover title box takes the primary one. */
  readonly primaryColor?: string | null;
  readonly accentColor?: string | null;
}

export interface RenderCover {
  /** Frame of the video used as cover; null takes the opening card. */
  readonly atMs: number | null;
  /** Library image used instead of a frame. */
  readonly assetId: number | null;
  /** Text drawn over the cover. */
  readonly title: string | null;
}

export interface ClipRange {
  readonly startMs: number;
  readonly endMs: number;
}

export const MIN_CLIP_MS = 3_000;
export const MAX_COVER_TITLE_CHARS = 80;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const qualitySchema = z.object({
  height: z
    .number()
    .int()
    .refine(value => (QUALITY_HEIGHTS as readonly number[]).includes(value))
    .nullable()
    .default(null),
  fps: z
    .number()
    .int()
    .refine(value => (QUALITY_FPS as readonly number[]).includes(value))
    .default(DEFAULT_FPS),
  crf: z
    .number()
    .int()
    .min(QUALITY_CRF_MIN)
    .max(QUALITY_CRF_MAX)
    .default(DEFAULT_CRF),
});

const captionStyleSchema = z.object({
  burn: z.boolean().default(true),
  font: z.enum(CAPTION_FONTS).default('sans'),
  sizeScale: z.number().min(0.5).max(2).default(1),
  position: z.enum(CAPTION_POSITIONS).default('bottom'),
  color: hex.default('#ffffff'),
  highlightColor: hex.default('#facc15'),
  highlight: z.boolean().default(false),
  box: z.boolean().default(false),
  uppercase: z.boolean().default(false),
});

const assetId = z.number().int().positive().nullable().default(null);

const brandSchema = z.object({
  logoAssetId: assetId,
  logoPosition: z.enum(LOGO_POSITIONS).default('top-right'),
  logoOpacity: z.number().min(0.1).max(1).default(0.85),
  logoScale: z.number().min(0.05).max(0.4).default(0.14),
  introAssetId: assetId,
  outroAssetId: assetId,
  primaryColor: hex.nullable().default(null),
  accentColor: hex.nullable().default(null),
});

const coverSchema = z.object({
  atMs: z.number().int().min(0).nullable().default(null),
  assetId,
  title: z
    .string()
    .trim()
    .max(MAX_COVER_TITLE_CHARS)
    .nullable()
    .default(null)
    .transform(value => (value ? value : null)),
});

const clipRangeSchema = z
  .object({
    startMs: z.number().int().min(0),
    endMs: z.number().int().positive(),
  })
  .refine(range => range.endMs - range.startMs >= MIN_CLIP_MS);

export class RenderFinishRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'RenderFinishRuleError';
  }
}

const strict =
  <S extends z.ZodType>(schema: S, code: string, message: string) =>
  (value: unknown): z.output<S> => {
    const parsed = schema.safeParse(value ?? {});
    if (!parsed.success) throw new RenderFinishRuleError(code, message);
    return parsed.data;
  };

const lenient =
  <S extends z.ZodType>(schema: S) =>
  (value: unknown): z.output<S> | null => {
    if (value === null || value === undefined) return null;
    const parsed = schema.safeParse(value);
    return parsed.success ? parsed.data : null;
  };

export const assertQuality = strict(
  qualitySchema,
  'INVALID_QUALITY',
  'La calidad no tiene la forma esperada.',
);
export const assertCaptionStyle = strict(
  captionStyleSchema,
  'INVALID_CAPTION_STYLE',
  'El estilo de subtítulos no tiene la forma esperada.',
);
export const assertBrand = strict(
  brandSchema,
  'INVALID_BRAND',
  'La marca no tiene la forma esperada.',
);
export const assertCover = strict(
  coverSchema,
  'INVALID_COVER',
  'La portada no tiene la forma esperada.',
);
export const assertClipRange = strict(
  clipRangeSchema,
  'INVALID_CLIP_RANGE',
  `Un corte dura al menos ${MIN_CLIP_MS / 1000} segundos y termina después de empezar.`,
);

/** Stored columns read back; anything malformed reads as "not set". */
export const parseQuality = lenient(qualitySchema);
export const parseCaptionStyle = lenient(captionStyleSchema);
export const parseBrand = lenient(brandSchema);
export const parseCover = lenient(coverSchema);
export const parseClipRange = lenient(clipRangeSchema);

/** Output frame for a template frame and a quality: even sides, the aspect kept. */
export const outputSize = (
  frame: { readonly width: number; readonly height: number },
  quality: RenderQuality | null | undefined,
): { width: number; height: number } => {
  if (!quality?.height) return { width: frame.width, height: frame.height };
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  // The quality height is the short side, so 720 means 720p in every orientation.
  if (frame.width < frame.height) {
    return {
      width: even(quality.height),
      height: even((frame.height * quality.height) / frame.width),
    };
  }
  return {
    width: even((frame.width * quality.height) / frame.height),
    height: even(quality.height),
  };
};

export const brandHasLogo = (
  brand: RenderBrand | null | undefined,
): brand is RenderBrand => Boolean(brand?.logoAssetId);
