import { SCENE_KINDS, SceneSpecRuleError, assertSceneSpec, type SceneKind, type SceneSpec } from './scene-kind';

/**
 * A storyboard is the script split into scenes: one idea per frame, which is
 * what lets the renderer give each part its own background and subtitle.
 */

/**
 * Camera move over the still. `auto` follows the look (push-in, or none on
 * `fijo`). `drift`, `pushPan` and `handheld` are the richer moves of animated
 * renders; on a plain render they read as `zoomIn`.
 */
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

/** How the scene enters from the previous one. */
export const SCENE_TRANSITIONS = ['fade', 'cut', 'slide', 'wipe', 'dissolve'] as const;
export type SceneTransition = (typeof SCENE_TRANSITIONS)[number];

/** Where the scene's cue sits; `hidden` shows the picture alone. */
export const SCENE_TEXT_POSITIONS = ['top', 'middle', 'bottom', 'hidden'] as const;
export type SceneTextPosition = (typeof SCENE_TEXT_POSITIONS)[number];

export interface RenderScene {
  /** Position in the video, from 0. */
  readonly index: number;
  readonly text: string;
  /** Asset the scene paints on; `null` means the template background. */
  readonly backgroundId: number | null;
  /** What the still shows; animated renders describe the clip with it. */
  readonly imagePrompt?: string;
  /** What moves during the scene; animated renders ask the clip model for it. */
  readonly action?: string;
  /** When set, the scene holds this many seconds instead of a text split. */
  readonly durationSeconds?: number;
  /** Silence before the scene's voice; set, the voice is read scene by scene. */
  readonly voicePauseMs?: number;
  readonly motion?: SceneMotion;
  readonly transition?: SceneTransition;
  readonly textPosition?: SceneTextPosition;
  /** What draws the scene in a rich render; absent is a still. */
  readonly kind?: SceneKind;
  /** What the kind's engine needs, with its defaults filled. */
  readonly spec?: SceneSpec;
}

export interface RenderSceneInput {
  text?: string;
  backgroundId?: number | null;
  imagePrompt?: string;
  action?: string;
  durationSeconds?: number;
  voicePauseMs?: number;
  motion?: string;
  transition?: string;
  textPosition?: string;
  kind?: string;
  spec?: unknown;
}

export interface RenderStoryboard {
  readonly scenes: readonly RenderScene[];
}

/** A scene is a paragraph. Beyond this the video becomes a slideshow. */
export const MAX_SCENES = 24;
export const MIN_SCENE_LENGTH = 1;
export const MAX_SCENE_LENGTH = 600;
export const MIN_SCENE_SECONDS = 1;
export const MAX_SCENE_SECONDS = 30;
export const MAX_IMAGE_PROMPT_LENGTH = 1000;
export const MAX_SCENE_ACTION_LENGTH = 300;

export class StoryboardRuleViolationError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'StoryboardRuleViolationError';
  }
}

/** Splits the script on blank lines: each paragraph is one scene. */
export function splitScriptIntoScenes(scriptText: string): string[] {
  const paragraphs = scriptText
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s*\n\s*/g, ' ').trim())
    .filter((paragraph) => paragraph.length > 0);

  if (paragraphs.length <= MAX_SCENES) {
    return paragraphs;
  }
  // Beyond the cap the tail joins the last scene instead of being dropped.
  const head = paragraphs.slice(0, MAX_SCENES - 1);
  const tail = paragraphs.slice(MAX_SCENES - 1).join(' ');
  return [...head, tail];
}

/** Derives the storyboard from the script when the client does not send one. */
export function buildStoryboard(scriptText: string): RenderStoryboard {
  const texts = splitScriptIntoScenes(scriptText);
  if (texts.length === 0) {
    throw new StoryboardRuleViolationError('script_empty', 'El guion no tiene texto para dividir.');
  }
  return {
    scenes: texts.map((text, index) => ({ index, text, backgroundId: null })),
  };
}

/**
 * Validates a storyboard sent by the client. A scene without text would render
 * an empty frame, so every scene must carry something to read.
 */
export function assertStoryboardInput(input: ReadonlyArray<RenderSceneInput>): RenderStoryboard {
  if (input.length === 0) {
    throw new StoryboardRuleViolationError('scenes_empty', 'El guion necesita al menos una escena.');
  }
  if (input.length > MAX_SCENES) {
    throw new StoryboardRuleViolationError(
      'scenes_too_many',
      `El guion no puede pasar de ${MAX_SCENES} escenas.`,
    );
  }
  const scenes = input.map((scene, index) => {
    const text = (scene.text ?? '').trim();
    if (text.length < MIN_SCENE_LENGTH) {
      throw new StoryboardRuleViolationError(
        'scene_empty',
        `La escena ${index + 1} no tiene texto.`,
      );
    }
    if (text.length > MAX_SCENE_LENGTH) {
      throw new StoryboardRuleViolationError(
        'scene_too_long',
        `La escena ${index + 1} pasa de ${MAX_SCENE_LENGTH} caracteres.`,
      );
    }
    const durationSeconds = scene.durationSeconds;
    if (
      durationSeconds !== undefined &&
      (!Number.isInteger(durationSeconds) ||
        durationSeconds < MIN_SCENE_SECONDS ||
        durationSeconds > MAX_SCENE_SECONDS)
    ) {
      throw new StoryboardRuleViolationError(
        'scene_duration',
        `La escena ${index + 1} debe durar entre ${MIN_SCENE_SECONDS} y ${MAX_SCENE_SECONDS} segundos.`,
      );
    }
    const voicePauseMs = voicePauseOf(scene.voicePauseMs);
    const motion = sceneOption(SCENE_MOTIONS, scene.motion, 'scene_motion', index);
    const transition = sceneOption(SCENE_TRANSITIONS, scene.transition, 'scene_transition', index);
    const textPosition = sceneOption(
      SCENE_TEXT_POSITIONS,
      scene.textPosition,
      'scene_text_position',
      index,
    );
    const imagePrompt =
      typeof scene.imagePrompt === 'string' && scene.imagePrompt.trim()
        ? scene.imagePrompt.trim().slice(0, MAX_IMAGE_PROMPT_LENGTH)
        : undefined;
    const action =
      typeof scene.action === 'string' && scene.action.trim()
        ? scene.action.trim().slice(0, MAX_SCENE_ACTION_LENGTH)
        : undefined;
    const kind = sceneOption(SCENE_KINDS, scene.kind, 'scene_kind', index);
    const spec = kind === undefined ? undefined : sceneSpecOf(kind, scene.spec, index);
    return {
      index,
      text,
      backgroundId: scene.backgroundId ?? null,
      ...(imagePrompt === undefined ? {} : { imagePrompt }),
      ...(action === undefined ? {} : { action }),
      ...(durationSeconds === undefined ? {} : { durationSeconds }),
      ...(voicePauseMs === undefined ? {} : { voicePauseMs }),
      ...(motion === undefined ? {} : { motion }),
      ...(transition === undefined ? {} : { transition }),
      ...(textPosition === undefined ? {} : { textPosition }),
      ...(kind === undefined ? {} : { kind, spec }),
    };
  });
  return { scenes };
}

export const MAX_VOICE_PAUSE_MS = 4000;

/** Whole milliseconds within 0..MAX_VOICE_PAUSE_MS; anything else is unset. */
export function voicePauseOf(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(MAX_VOICE_PAUSE_MS, Math.max(0, Math.round(value)));
}

function sceneSpecOf(kind: SceneKind, value: unknown, index: number): SceneSpec {
  try {
    return assertSceneSpec(kind, value);
  } catch (error) {
    if (error instanceof SceneSpecRuleError) {
      throw new StoryboardRuleViolationError(error.code, `La escena ${index + 1}: ${error.message}`);
    }
    throw error;
  }
}

function sceneOption<T extends string>(
  allowed: readonly T[],
  value: string | undefined,
  code: string,
  index: number,
): T | undefined {
  if (value === undefined || value === null) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new StoryboardRuleViolationError(
      code,
      `La escena ${index + 1} tiene un ajuste desconocido: ${value}.`,
    );
  }
  return value as T;
}

/** The whole storyboard as one text block, for the voice engine. */
export function storyboardToScript(storyboard: RenderStoryboard): string {
  return storyboard.scenes.map((scene) => scene.text).join('\n\n');
}
