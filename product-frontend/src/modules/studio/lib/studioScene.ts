import { cleanSceneSpec, isSceneKind, type SceneKind, type SceneSpec } from './sceneKind';

/** Same caps as the backend storyboard rules. */
export const MAX_SCENES = 24;
export const MAX_SCENE_LENGTH = 600;
export const MAX_SCENE_ACTION_LENGTH = 300;
export const MIN_SCENE_SECONDS = 1;
export const MAX_SCENE_SECONDS = 30;

export const SCENE_MOTIONS = [
  'auto',
  'zoomIn',
  'zoomOut',
  'panLeft',
  'panRight',
  'fijo',
  'drift',
  'pushPan',
  'handheld',
] as const;
export type SceneMotion = (typeof SCENE_MOTIONS)[number];

export const SCENE_TRANSITIONS = ['fade', 'cut', 'slide', 'wipe', 'dissolve'] as const;
export type SceneTransition = (typeof SCENE_TRANSITIONS)[number];

export const SCENE_TEXT_POSITIONS = ['top', 'middle', 'bottom', 'hidden'] as const;
export type SceneTextPosition = (typeof SCENE_TEXT_POSITIONS)[number];

/** One scene of the storyboard, with an id that survives reorders. */
export interface StudioScene {
  id: string;
  /** Narration and subtitle. */
  text: string;
  /** What the image shows; absent means the scene text. */
  imagePrompt?: string;
  /** What moves during the scene when it is animated with AI; absent means the scene text. */
  action?: string;
  /** Library asset the scene paints on; `null` means the style background. */
  backgroundId: number | null;
  /** Stills generated or uploaded for this scene, newest last. */
  history: number[];
  /** Absent means the render splits the time by text length. */
  durationSeconds?: number;
  /** Silence before this scene's voice; set, the voice is read scene by scene. */
  voicePauseMs?: number;
  motion?: SceneMotion;
  transition?: SceneTransition;
  textPosition?: SceneTextPosition;
  /** What draws the scene in a rich render; absent is the still that moves. */
  kind?: SceneKind;
  /** What the kind's engine needs; the backend fills the defaults. */
  spec?: SceneSpec;
}

/** The scene as `scenes.json` and the render job carry it: no empty fields. */
export type StoredScene = Omit<StudioScene, 'id' | 'history'> & {
  id?: string;
  history?: number[];
};

let fallbackCounter = 0;

export function newSceneId(): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  fallbackCounter += 1;
  return `scene-${Date.now().toString(36)}-${fallbackCounter}`;
}

export function newScene(patch: Partial<StudioScene> = {}): StudioScene {
  return { id: newSceneId(), text: '', backgroundId: null, history: [], ...patch };
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | undefined =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;

const positiveInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;

export const MAX_VOICE_PAUSE_MS = 4000;

/** Whole milliseconds within 0..MAX_VOICE_PAUSE_MS; anything else is unset. */
export const voicePauseOf = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(MAX_VOICE_PAUSE_MS, Math.max(0, Math.round(value)))
    : undefined;

/** Reads one stored item. `null` when it is neither a string nor a scene with text. */
export function storedSceneOf(item: unknown): StoredScene | null {
  if (typeof item === 'string') return { text: item, backgroundId: null };
  if (!item || typeof item !== 'object') return null;
  const scene = item as Record<string, unknown>;
  if (typeof scene.text !== 'string') return null;
  const history = Array.isArray(scene.history)
    ? scene.history.filter((id): id is number => positiveInt(id) !== undefined)
    : [];
  return compactScene({
    id: typeof scene.id === 'string' && scene.id ? scene.id : undefined,
    text: scene.text,
    imagePrompt:
      typeof scene.imagePrompt === 'string' && scene.imagePrompt.trim()
        ? scene.imagePrompt
        : undefined,
    action: typeof scene.action === 'string' && scene.action.trim() ? scene.action : undefined,
    backgroundId: positiveInt(scene.backgroundId) ?? null,
    history,
    durationSeconds: positiveInt(scene.durationSeconds),
    voicePauseMs: voicePauseOf(scene.voicePauseMs),
    motion: oneOf(SCENE_MOTIONS, scene.motion),
    transition: oneOf(SCENE_TRANSITIONS, scene.transition),
    textPosition: oneOf(SCENE_TEXT_POSITIONS, scene.textPosition),
    ...(isSceneKind(scene.kind) && scene.kind !== 'still'
      ? { kind: scene.kind, spec: cleanSceneSpec(scene.kind, scene.spec) }
      : {}),
  });
}

/** Drops absent and default-empty fields so the stored JSON stays small. */
function compactScene(scene: StoredScene): StoredScene {
  const out: StoredScene = { text: scene.text, backgroundId: scene.backgroundId };
  if (scene.id) out.id = scene.id;
  if (scene.imagePrompt?.trim()) out.imagePrompt = scene.imagePrompt;
  if (scene.action?.trim()) out.action = scene.action;
  if (scene.history && scene.history.length > 0) out.history = [...scene.history];
  if (scene.durationSeconds !== undefined) out.durationSeconds = scene.durationSeconds;
  if (scene.voicePauseMs !== undefined) out.voicePauseMs = scene.voicePauseMs;
  if (scene.motion !== undefined) out.motion = scene.motion;
  if (scene.transition !== undefined) out.transition = scene.transition;
  if (scene.textPosition !== undefined) out.textPosition = scene.textPosition;
  if (scene.kind !== undefined && scene.kind !== 'still') {
    out.kind = scene.kind;
    out.spec = cleanSceneSpec(scene.kind, scene.spec);
  }
  return out;
}

export function sceneFromStored(stored: StoredScene): StudioScene {
  const history = [...(stored.history ?? [])];
  if (stored.backgroundId !== null && !history.includes(stored.backgroundId)) {
    history.push(stored.backgroundId);
  }
  return { ...stored, id: stored.id ?? newSceneId(), history };
}

export function sceneToStored(scene: StudioScene): StoredScene {
  return compactScene({ ...scene, text: scene.text.trim() });
}

/** Scenes with text, in order: what the render and `scenes.json` keep. */
export function filledScenes(scenes: readonly StudioScene[] | null): StudioScene[] {
  return (scenes ?? []).filter(scene => scene.text.trim().length > 0);
}

/** Splits the script into scenes on blank lines; an empty script gives one empty scene. */
export function scenesFromScript(script: string): StudioScene[] {
  const parts = script
    .split(/\n{2,}/)
    .map(part => part.replace(/\s*\n\s*/g, ' ').trim())
    .filter(Boolean);
  if (parts.length === 0) return [newScene()];
  if (parts.length > MAX_SCENES) {
    const head = parts.slice(0, MAX_SCENES - 1);
    parts.splice(0, parts.length, ...head, parts.slice(MAX_SCENES - 1).join(' '));
  }
  return parts.map(text => newScene({ text }));
}

export function scenesToScript(scenes: readonly StudioScene[]): string {
  return scenes
    .map(scene => scene.text.trim())
    .filter(Boolean)
    .join('\n\n');
}
