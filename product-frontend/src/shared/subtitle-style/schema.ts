/**
 * Subtitle style v2 (PLAN-SUBTITULOS). This folder is copied byte for byte
 * into uxideoar-backend and uxideoar-frontend; edit it in one repo and run
 * `node src/shared/subtitle-style/sync.mjs` so both copies stay equal.
 * Sizes are relative: font sizes to the short side of the frame, paddings,
 * outline and shadow to the font size, offsets and widths to the frame.
 */
import { z } from 'zod/v4';

export const SUBTITLE_STYLE_VERSION = 2 as const;

export const FONT_SOURCES = ['catalog', 'user', 'kit'] as const;
export const TEXT_CASES = ['normal', 'upper', 'lower', 'title'] as const;
export const BOX_MODES = ['none', 'line', 'block'] as const;
export const ANCHORS = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;
export const TEXT_ALIGNS = ['left', 'center', 'right'] as const;
/** line: whole cue; word: one word; short: 2 to 3 words; count: N words. */
export const CHUNKING_MODES = ['line', 'word', 'short', 'count'] as const;
export const MOTION_TYPES = [
  'none',
  'fade',
  'pop',
  'zoom',
  'bounce',
  'slide-up',
  'slide-down',
  'slide-left',
  'slide-right',
  'blur',
  'typewriter',
  'wave',
  'spin',
] as const;
export const MOTION_UNITS = ['block', 'word', 'letter'] as const;
export const ACTIVE_MODES = [
  'none',
  'color',
  'color-scale',
  'pill',
  'karaoke',
  'spoken',
  'underline',
] as const;

export type FontSource = (typeof FONT_SOURCES)[number];
export type TextCase = (typeof TEXT_CASES)[number];
export type BoxMode = (typeof BOX_MODES)[number];
export type Anchor = (typeof ANCHORS)[number];
export type TextAlign = (typeof TEXT_ALIGNS)[number];
export type ChunkingMode = (typeof CHUNKING_MODES)[number];
export type MotionType = (typeof MOTION_TYPES)[number];
export type MotionUnit = (typeof MOTION_UNITS)[number];
export type ActiveMode = (typeof ACTIVE_MODES)[number];

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const opacity = z.number().min(0).max(1);

export const fontRefSchema = z.object({
  source: z.enum(FONT_SOURCES).default('catalog'),
  /** Catalog id, user font family, or ignored for the kit font. */
  id: z.string().trim().min(1).max(120).default('dejavu'),
});

const textSchema = z.object({
  font: fontRefSchema.prefault({}),
  weight: z.number().int().min(100).max(900).default(700),
  italic: z.boolean().default(false),
  underline: z.boolean().default(false),
  strike: z.boolean().default(false),
  /** 1 is 5 % of the short side of the frame. */
  sizeScale: z.number().min(0.3).max(3).default(1),
  /** Extra space between letters, in font sizes. */
  letterSpacing: z.number().min(-0.2).max(1).default(0),
  lineSpacing: z.number().min(0.8).max(2.5).default(1),
  textCase: z.enum(TEXT_CASES).default('normal'),
  scaleX: z.number().min(50).max(200).default(100),
  scaleY: z.number().min(50).max(200).default(100),
  /** Degrees, clockwise. */
  rotation: z.number().min(-45).max(45).default(0),
});

const fillSchema = z.object({
  color: hexColor.default('#ffffff'),
  opacity: opacity.default(1),
});

const outlineSchema = z.object({
  color: hexColor.default('#000000'),
  /** In font sizes. */
  width: z.number().min(0).max(0.5).default(0.07),
  opacity: opacity.default(1),
  /** Edge softness, 0 to 10. */
  blur: z.number().min(0).max(10).default(0),
});

const shadowSchema = z.object({
  color: hexColor.default('#000000'),
  opacity: opacity.default(0),
  /** In font sizes. */
  offsetX: z.number().min(-0.5).max(0.5).default(0.04),
  offsetY: z.number().min(-0.5).max(0.5).default(0.04),
  blur: z.number().min(0).max(10).default(0),
});

const boxSchema = z.object({
  mode: z.enum(BOX_MODES).default('none'),
  color: hexColor.default('#000000'),
  opacity: opacity.default(0.6),
  /** In font sizes. */
  paddingX: z.number().min(0).max(1.5).default(0.3),
  paddingY: z.number().min(0).max(1.5).default(0.12),
  /** Corner radius, 0..1 of half the box's short side (boxes are drawn shapes). */
  radius: z.number().min(0).max(1).default(0),
});

const positionSchema = z.object({
  anchor: z.enum(ANCHORS).default('bottom-center'),
  /** Percent of the frame width and height. */
  offsetX: z.number().min(-45).max(45).default(0),
  offsetY: z.number().min(-45).max(45).default(0),
  /** Widest a line may be, in percent of the frame width. */
  maxWidth: z.number().min(20).max(100).default(88),
  align: z.enum(TEXT_ALIGNS).default('center'),
});

const chunkingSchema = z.object({
  mode: z.enum(CHUNKING_MODES).default('line'),
  /** Words per block in `count` mode. */
  count: z.number().int().min(1).max(12).default(3),
  maxLines: z.number().int().min(1).max(3).default(2),
  /** Null works it out from the frame, the font size and maxWidth. */
  maxCharsPerLine: z.number().int().min(8).max(80).nullable().default(null),
  breakOnPause: z.boolean().default(true),
  pauseMs: z.number().int().min(100).max(3000).default(700),
  minDurationMs: z.number().int().min(0).max(3000).default(300),
});

const enterSchema = z.object({
  type: z.enum(MOTION_TYPES).default('none'),
  durationMs: z.number().int().min(0).max(3000).default(250),
  unit: z.enum(MOTION_UNITS).default('block'),
  /** Delay between words or letters; 0 spreads them over the duration. */
  staggerMs: z.number().int().min(0).max(1000).default(60),
});

const exitSchema = z.object({
  type: z.enum(MOTION_TYPES).default('none'),
  durationMs: z.number().int().min(0).max(3000).default(200),
});

const activeSchema = z.object({
  mode: z.enum(ACTIVE_MODES).default('none'),
  color: hexColor.default('#facc15'),
  scale: z.number().min(1).max(1.8).default(1.15),
  boxColor: hexColor.default('#facc15'),
  boxRadius: z.number().min(0).max(1).default(0.3),
  transitionMs: z.number().int().min(0).max(1000).default(80),
});

const emphasisSchema = z.object({
  enabled: z.boolean().default(false),
  color: hexColor.default('#facc15'),
  scale: z.number().min(1).max(1.8).default(1.1),
  weight: z.number().int().min(100).max(900).default(900),
  font: fontRefSchema.nullable().default(null),
  /** Most key words the AI marks per cue. */
  maxPerCue: z.number().int().min(1).max(6).default(2),
});

export const subtitleStyleSchema = z.object({
  version: z.literal(SUBTITLE_STYLE_VERSION).default(SUBTITLE_STYLE_VERSION),
  text: textSchema.prefault({}),
  fill: fillSchema.prefault({}),
  outline: outlineSchema.prefault({}),
  shadow: shadowSchema.prefault({}),
  box: boxSchema.prefault({}),
  position: positionSchema.prefault({}),
  chunking: chunkingSchema.prefault({}),
  enter: enterSchema.prefault({}),
  exit: exitSchema.prefault({}),
  active: activeSchema.prefault({}),
  emphasis: emphasisSchema.prefault({}),
  /** False delivers only the .srt; nothing is burned. */
  burn: z.boolean().default(true),
});

export type FontRef = z.output<typeof fontRefSchema>;
export type SubtitleStyle = z.output<typeof subtitleStyleSchema>;
/** What a client may send: every group and field is optional. */
export type SubtitleStyleInput = z.input<typeof subtitleStyleSchema>;

export class SubtitleStyleError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly issues: readonly string[] = [],
  ) {
    super(message);
    this.name = 'SubtitleStyleError';
  }
}

export const defaultSubtitleStyle = (): SubtitleStyle => subtitleStyleSchema.parse({});

/** Strict: a v2 style (or a v1 one, converted) or a SubtitleStyleError. */
export const assertSubtitleStyle = (value: unknown): SubtitleStyle => {
  if (isCaptionStyleV1(value)) return captionStyleV1ToV2(value);
  const parsed = subtitleStyleSchema.safeParse(value ?? {});
  if (!parsed.success)
    throw new SubtitleStyleError(
      'INVALID_SUBTITLE_STYLE',
      'El estilo de subtítulos no tiene la forma esperada.',
      parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`),
    );
  return parsed.data;
};

/** Lenient: stored JSON in v1 or v2; anything malformed reads as null. */
export const parseSubtitleStyle = (value: unknown): SubtitleStyle | null => {
  if (value === null || value === undefined) return null;
  try {
    return assertSubtitleStyle(value);
  } catch {
    return null;
  }
};

/** The first caption style (Video.captionStyle before v2). */
export interface CaptionStyleV1 {
  readonly burn?: boolean;
  readonly font?: 'sans' | 'serif' | 'mono';
  readonly sizeScale?: number;
  readonly position?: 'top' | 'middle' | 'bottom';
  readonly color?: string;
  readonly highlightColor?: string;
  readonly highlight?: boolean;
  readonly box?: boolean;
  readonly uppercase?: boolean;
}

export const isCaptionStyleV1 = (value: unknown): value is CaptionStyleV1 =>
  typeof value === 'object' &&
  value !== null &&
  !('version' in value) &&
  !('text' in value) &&
  ('font' in value || 'sizeScale' in value || 'highlight' in value);

const V1_FONT: Record<string, string> = {
  sans: 'dejavu',
  serif: 'lora',
  mono: 'jetbrains-mono',
};

const V1_ANCHOR: Record<string, Anchor> = {
  top: 'top-center',
  middle: 'middle-center',
  bottom: 'bottom-center',
};

const validHex = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;

/** Same look in v2: font, size, place, colours, box, highlight, case. */
export const captionStyleV1ToV2 = (v1: CaptionStyleV1): SubtitleStyle =>
  subtitleStyleSchema.parse({
    text: {
      font: { source: 'catalog', id: V1_FONT[v1.font ?? 'sans'] ?? 'dejavu' },
      weight: 700,
      sizeScale: Math.min(3, Math.max(0.3, Number(v1.sizeScale ?? 1) || 1)),
      textCase: v1.uppercase ? 'upper' : 'normal',
    },
    fill: { color: validHex(v1.color, '#ffffff') },
    box: v1.box
      ? { mode: 'line', color: '#000000', opacity: 1, paddingX: 0.25, paddingY: 0.25 }
      : { mode: 'none' },
    position: { anchor: V1_ANCHOR[v1.position ?? 'bottom'] ?? 'bottom-center' },
    active: v1.highlight
      ? { mode: 'color', color: validHex(v1.highlightColor, '#facc15') }
      : { mode: 'none', color: validHex(v1.highlightColor, '#facc15') },
    burn: v1.burn !== false,
  });

const sortKeys = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(sortKeys)
    : value !== null && typeof value === 'object'
      ? Object.fromEntries(
          Object.keys(value as Record<string, unknown>)
            .sort()
            .map(key => [key, sortKeys((value as Record<string, unknown>)[key])]),
        )
      : value;

/** Stable text of a style: equal looks give equal keys (used to merge duplicates). */
export const subtitleStyleKey = (style: SubtitleStyle): string => JSON.stringify(sortKeys(style));
