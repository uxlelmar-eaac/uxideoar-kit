/** Same kinds and options as the backend `scene-kind.ts`; the backend fills the defaults. */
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
export type SceneIcon = (typeof SCENE_ICONS)[number];

export const MOTION_LAYOUTS = ['title', 'bullets', 'stat', 'quote', 'lower-third'] as const;
export const CARTOON_CHARACTERS = ['blob', 'robot', 'kid', 'cat'] as const;
export const CARTOON_MOODS = ['happy', 'surprised', 'thinking', 'sad'] as const;
export const CARTOON_ACTIONS = ['talk', 'wave', 'jump', 'point', 'walk'] as const;
export const CARTOON_SETTINGS = ['plain', 'park', 'office', 'space', 'room'] as const;
export const DIAGRAM_CHARTS = ['bars', 'line', 'pie', 'flow', 'timeline', 'formula', 'compare'] as const;
export const AI_VIDEO_STYLES = ['cinematic', 'anime', '3d', 'clay', 'cartoon', 'watercolor', 'realistic'] as const;
export const AVATAR_PRESENTERS = ['stylized', 'portrait'] as const;

/** The enum options of each kind, so the inspector draws one select per field. */
export const SPEC_CHOICES = {
  'motion-graphics': { layout: MOTION_LAYOUTS },
  cartoon: {
    character: CARTOON_CHARACTERS,
    mood: CARTOON_MOODS,
    action: CARTOON_ACTIONS,
    setting: CARTOON_SETTINGS,
  },
  diagram: { chart: DIAGRAM_CHARTS },
  'ai-video': { style: AI_VIDEO_STYLES },
  avatar: { presenter: AVATAR_PRESENTERS, character: CARTOON_CHARACTERS },
} as const satisfies Partial<Record<SceneKind, Record<string, readonly string[]>>>;

/** Free text fields per kind with their backend caps. */
export const SPEC_TEXTS = {
  'motion-graphics': { headline: 90 },
  whiteboard: { headline: 90 },
  cartoon: { speech: 90 },
  diagram: { title: 90, unit: 12, formula: 120 },
  'ai-video': { prompt: 600 },
} as const satisfies Partial<Record<SceneKind, Record<string, number>>>;

/** Plain JSON the engine of the kind reads; only known keys survive `cleanSceneSpec`. */
export type SceneSpec = Record<string, unknown>;

export const isSceneKind = (value: unknown): value is SceneKind =>
  typeof value === 'string' && (SCENE_KINDS as readonly string[]).includes(value);

const texts = (value: unknown, max: number, maxLength: number): string[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const items = value
    .filter((item): item is string => typeof item === 'string')
    .map(item => item.trim().slice(0, maxLength))
    .filter(Boolean)
    .slice(0, max);
  return items.length > 0 ? items : undefined;
};

const numbers = (value: unknown, max: number): number[] | undefined => {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)).slice(0, max);
  return items.length > 0 ? items : undefined;
};

const icons = (value: unknown, max: number): SceneIcon[] | undefined => {
  const items = texts(value, max, 20)?.filter((item): item is SceneIcon =>
    (SCENE_ICONS as readonly string[]).includes(item),
  );
  return items && items.length > 0 ? items : undefined;
};

/**
 * Keeps what the backend schema accepts for the kind and drops empty fields,
 * so a half-filled form never makes the render reject the storyboard.
 */
export function cleanSceneSpec(kind: SceneKind, value: unknown): SceneSpec {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const out: SceneSpec = {};
  const choices: Record<string, readonly string[]> = (SPEC_CHOICES as Record<string, Record<string, readonly string[]>>)[kind] ?? {};
  for (const [field, allowed] of Object.entries(choices)) {
    if (typeof raw[field] === 'string' && allowed.includes(raw[field] as string)) out[field] = raw[field];
  }
  const caps: Record<string, number> = (SPEC_TEXTS as Record<string, Record<string, number>>)[kind] ?? {};
  for (const [field, max] of Object.entries(caps)) {
    const text = typeof raw[field] === 'string' ? (raw[field] as string).trim().slice(0, max) : '';
    if (text) out[field] = text;
  }
  const lists: Record<string, unknown> = {
    bullets: kind === 'motion-graphics' ? texts(raw.bullets, 5, 80) : undefined,
    icons: kind === 'whiteboard' ? icons(raw.icons, 4) : undefined,
    props: kind === 'cartoon' ? icons(raw.props, 3) : undefined,
    labels: kind === 'diagram' ? texts(raw.labels, 8, 40) : undefined,
    values: kind === 'diagram' ? numbers(raw.values, 8) : undefined,
    steps: kind === 'diagram' ? texts(raw.steps, 6, 60) : undefined,
  };
  for (const [field, list] of Object.entries(lists)) if (list) out[field] = list;
  if (kind === 'motion-graphics' && raw.stat && typeof raw.stat === 'object') {
    const stat = raw.stat as Record<string, unknown>;
    const statValue = typeof stat.value === 'string' ? stat.value.trim().slice(0, 16) : '';
    const label = typeof stat.label === 'string' ? stat.label.trim().slice(0, 60) : '';
    if (statValue && label) out.stat = { value: statValue, label };
  }
  if (kind === 'whiteboard' && typeof raw.handwriting === 'boolean') out.handwriting = raw.handwriting;
  if (kind === 'avatar' && typeof raw.portraitAssetId === 'number' && Number.isInteger(raw.portraitAssetId) && raw.portraitAssetId > 0) {
    out.portraitAssetId = raw.portraitAssetId;
  }
  return out;
}

/** "a, b; c" in a text field becomes a list. */
export const listOfText = (value: string): string[] =>
  value
    .split(/[\n;,]/u)
    .map(item => item.trim())
    .filter(Boolean);

/** "40; 25" or "40 25" or "1,5, 2" (comma plus space separates, a bare comma is a decimal). */
export const listOfNumbers = (value: string): number[] =>
  value
    .replace(/,\s+/gu, ';')
    .split(/[\n;\s]+/u)
    .filter(Boolean)
    .map(item => Number(item.replace(',', '.')))
    .filter(Number.isFinite);
