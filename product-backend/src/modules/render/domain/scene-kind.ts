/**
 * What a scene is, beyond a still: each kind is drawn by its own engine
 * (`scene-clip-engine.ts`) as a real animated clip. The spec carries what
 * that engine needs; it is plain data the planner or the user fills in, so
 * no engine ever runs code written by a model.
 */
import { z } from 'zod';

export const SCENE_KINDS = [
  'still',
  'motion-graphics',
  'cartoon',
  'whiteboard',
  'diagram',
  'ai-video',
  'avatar',
] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export const isSceneKind = (value: unknown): value is SceneKind =>
  typeof value === 'string' && (SCENE_KINDS as readonly string[]).includes(value);

/** Pictograms the whiteboard and cartoon templates know how to draw. */
export const SCENE_ICONS = [
  'lightbulb',
  'gear',
  'chart',
  'person',
  'arrow',
  'check',
  'clock',
  'globe',
  'money',
  'heart',
  'star',
  'book',
  'rocket',
  'phone',
] as const;

export const MOTION_LAYOUTS = ['title', 'bullets', 'stat', 'quote', 'lower-third'] as const;
export const CARTOON_CHARACTERS = ['blob', 'robot', 'kid', 'cat'] as const;
export const CARTOON_MOODS = ['happy', 'surprised', 'thinking', 'sad'] as const;
export const CARTOON_ACTIONS = ['talk', 'wave', 'jump', 'point', 'walk'] as const;
export const CARTOON_SETTINGS = ['plain', 'park', 'office', 'space', 'room'] as const;
export const DIAGRAM_CHARTS = ['bars', 'line', 'pie', 'flow', 'timeline', 'formula', 'compare'] as const;
export const AI_VIDEO_STYLES = ['cinematic', 'anime', '3d', 'clay', 'cartoon', 'watercolor', 'realistic'] as const;
export const AVATAR_PRESENTERS = ['stylized', 'portrait'] as const;

const shortText = (max: number) => z.string().trim().min(1).max(max);
const hexColour = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const motionGraphicsSpec = z.object({
  layout: z.enum(MOTION_LAYOUTS).default('title'),
  headline: shortText(90).optional(),
  bullets: z.array(shortText(80)).max(5).optional(),
  stat: z.object({ value: shortText(16), label: shortText(60) }).optional(),
  accent: hexColour.optional(),
});

const whiteboardSpec = z.object({
  headline: shortText(90).optional(),
  icons: z.array(z.enum(SCENE_ICONS)).max(4).optional(),
  handwriting: z.boolean().default(true),
});

const cartoonSpec = z.object({
  character: z.enum(CARTOON_CHARACTERS).default('blob'),
  mood: z.enum(CARTOON_MOODS).default('happy'),
  action: z.enum(CARTOON_ACTIONS).default('talk'),
  setting: z.enum(CARTOON_SETTINGS).default('plain'),
  props: z.array(z.enum(SCENE_ICONS)).max(3).optional(),
  speech: shortText(90).optional(),
});

const diagramSpec = z.object({
  chart: z.enum(DIAGRAM_CHARTS).default('bars'),
  title: shortText(90).optional(),
  labels: z.array(shortText(40)).max(8).optional(),
  values: z.array(z.number().finite()).max(8).optional(),
  steps: z.array(shortText(60)).max(6).optional(),
  formula: shortText(120).optional(),
  unit: shortText(12).optional(),
});

const aiVideoSpec = z.object({
  prompt: shortText(600).optional(),
  style: z.enum(AI_VIDEO_STYLES).default('cinematic'),
});

const avatarSpec = z.object({
  presenter: z.enum(AVATAR_PRESENTERS).default('stylized'),
  /** Portrait from the library for the GPU talking head; the stylized presenter needs none. */
  portraitAssetId: z.number().int().positive().optional(),
  character: z.enum(CARTOON_CHARACTERS).default('robot'),
});

const SPEC_SCHEMAS = {
  still: z.object({}),
  'motion-graphics': motionGraphicsSpec,
  cartoon: cartoonSpec,
  whiteboard: whiteboardSpec,
  diagram: diagramSpec,
  'ai-video': aiVideoSpec,
  avatar: avatarSpec,
} as const satisfies Record<SceneKind, z.ZodTypeAny>;

export type MotionGraphicsSpec = z.infer<typeof motionGraphicsSpec>;
export type WhiteboardSpec = z.infer<typeof whiteboardSpec>;
export type CartoonSpec = z.infer<typeof cartoonSpec>;
export type DiagramSpec = z.infer<typeof diagramSpec>;
export type AiVideoSpec = z.infer<typeof aiVideoSpec>;
export type AvatarSpec = z.infer<typeof avatarSpec>;
export type SceneSpec = Readonly<Record<string, unknown>>;

export class SceneSpecRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'SceneSpecRuleError';
  }
}

/** The spec with its defaults filled; throws when it does not fit the kind. */
export const assertSceneSpec = (kind: SceneKind, value: unknown): SceneSpec => {
  const parsed = SPEC_SCHEMAS[kind].safeParse(value ?? {});
  if (!parsed.success) {
    throw new SceneSpecRuleError('scene_spec', `El detalle de la escena no encaja con el tipo ${kind}.`);
  }
  return parsed.data as SceneSpec;
};

/** Stored spec read back: anything malformed reads as the kind's defaults. */
export const parseSceneSpec = (kind: SceneKind, value: unknown): SceneSpec => {
  const parsed = SPEC_SCHEMAS[kind].safeParse(value ?? {});
  return (parsed.success ? parsed.data : SPEC_SCHEMAS[kind].parse({})) as SceneSpec;
};

/** Kinds whose clip draws the scene text itself (headline, bullets, labels). */
export const KINDS_WITH_DRAWN_TEXT: ReadonlySet<SceneKind> = new Set<SceneKind>([
  'motion-graphics',
  'whiteboard',
  'diagram',
]);

/** Kinds whose character moves its mouth with the narration of the scene. */
export const KINDS_WITH_LIP_SYNC: ReadonlySet<SceneKind> = new Set<SceneKind>(['cartoon', 'avatar']);
