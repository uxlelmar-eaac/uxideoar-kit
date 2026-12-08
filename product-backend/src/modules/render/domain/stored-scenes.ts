import {
  SCENE_MOTIONS,
  SCENE_TEXT_POSITIONS,
  SCENE_TRANSITIONS,
  voicePauseOf,
  type RenderSceneInput,
  type SceneMotion,
  type SceneTextPosition,
  type SceneTransition,
} from './render-storyboard';
import { isSceneKind, parseSceneSpec, type SceneKind, type SceneSpec } from './scene-kind';

/**
 * One scene as `scenes.json` keeps it. Older projects stored plain strings or
 * `{ text, backgroundId }`; both still read as this shape.
 */
export interface StoredScene {
  readonly id?: string;
  readonly text: string;
  /** What the image shows; absent means the scene text. */
  readonly imagePrompt?: string;
  /** What moves during the scene; absent lets the clip model read the scene text. */
  readonly action?: string;
  readonly backgroundId: number | null;
  /** Every still generated or uploaded for this scene, newest last. */
  readonly history?: readonly number[];
  readonly durationSeconds?: number;
  readonly voicePauseMs?: number;
  readonly motion?: SceneMotion;
  readonly transition?: SceneTransition;
  readonly textPosition?: SceneTextPosition;
  readonly kind?: SceneKind;
  readonly spec?: SceneSpec;
}

const oneOf = <T extends string>(allowed: readonly T[], value: unknown): T | undefined =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;

const positiveInt = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : undefined;

/** Reads one stored item; unknown fields and invalid values are dropped. */
export const storedSceneOf = (item: unknown): StoredScene => {
  if (typeof item === 'string') return { text: item, backgroundId: null };
  const scene = (item ?? {}) as Record<string, unknown>;
  const history = Array.isArray(scene.history)
    ? scene.history.filter((id): id is number => positiveInt(id) !== undefined)
    : undefined;
  const imagePrompt =
    typeof scene.imagePrompt === 'string' && scene.imagePrompt.trim().length > 0
      ? scene.imagePrompt
      : undefined;
  const action =
    typeof scene.action === 'string' && scene.action.trim().length > 0 ? scene.action : undefined;
  const kind = isSceneKind(scene.kind) ? scene.kind : undefined;
  const optional = {
    id: typeof scene.id === 'string' && scene.id.length > 0 ? scene.id : undefined,
    imagePrompt,
    action,
    history: history && history.length > 0 ? history : undefined,
    durationSeconds: positiveInt(scene.durationSeconds),
    voicePauseMs: voicePauseOf(scene.voicePauseMs),
    motion: oneOf(SCENE_MOTIONS, scene.motion),
    transition: oneOf(SCENE_TRANSITIONS, scene.transition),
    textPosition: oneOf(SCENE_TEXT_POSITIONS, scene.textPosition),
    kind,
    spec: kind === undefined ? undefined : parseSceneSpec(kind, scene.spec),
  };
  return {
    text: typeof scene.text === 'string' ? scene.text : '',
    backgroundId: positiveInt(scene.backgroundId) ?? null,
    ...Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== undefined)),
  };
};

/** Reads `scenes.json` in any stored shape. `null` when missing, empty or not JSON. */
export const parseStoredScenes = (raw: string | null | undefined): StoredScene[] | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map(storedSceneOf);
  } catch {
    return null;
  }
};

/** The scenes with text, reduced to what the render job takes. */
export const renderScenesOf = (raw: string | null | undefined): RenderSceneInput[] | undefined =>
  parseStoredScenes(raw)
    ?.filter((scene) => scene.text.trim().length > 0)
    .map(({ text, backgroundId, imagePrompt, action, durationSeconds, voicePauseMs, motion, transition, textPosition, kind, spec }) => ({
      text,
      backgroundId,
      imagePrompt,
      action,
      durationSeconds,
      voicePauseMs,
      motion,
      transition,
      textPosition,
      kind,
      spec,
    }));
