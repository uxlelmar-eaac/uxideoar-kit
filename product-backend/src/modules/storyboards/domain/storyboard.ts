import { randomUUID } from 'node:crypto';
import {
  MAX_SCENES,
  splitScriptIntoScenes,
} from '../../render/domain/render-storyboard';
import {
  storedSceneOf,
  type StoredScene,
} from '../../render/domain/stored-scenes';

export const TITLE_MAX_CHARS = 120;
export const MAX_STORYBOARD_SCENES = MAX_SCENES;
export const MAX_SCENE_TEXT_CHARS = 600;
const MAX_HISTORY = 40;

export class StoryboardRuleError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** A storyboard scene always has an id and a history, so the editor can move it whole. */
export interface StoryboardScene extends StoredScene {
  readonly id: string;
  readonly history: readonly number[];
}

const withIdentity = (scene: StoredScene): StoryboardScene => {
  const history = [...(scene.history ?? [])];
  if (scene.backgroundId !== null && !history.includes(scene.backgroundId))
    history.push(scene.backgroundId);
  return {
    ...scene,
    id: scene.id ?? randomUUID(),
    history: history.slice(-MAX_HISTORY),
  };
};

/** Scenes as stored; anything malformed is dropped rather than failing the read. */
export function parseStoryboardScenes(value: unknown): StoryboardScene[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_STORYBOARD_SCENES)
    .map(item => withIdentity(storedSceneOf(item)));
}

/** Scenes sent by the editor: within the render limits and with unique ids. */
export function assertStoryboardScenes(value: unknown): StoryboardScene[] {
  if (!Array.isArray(value)) {
    throw new StoryboardRuleError(
      'scenes_invalid',
      'Las escenas no tienen la forma esperada.',
    );
  }
  if (value.length > MAX_STORYBOARD_SCENES) {
    throw new StoryboardRuleError(
      'scenes_too_many',
      `No puede haber más de ${MAX_STORYBOARD_SCENES} escenas.`,
    );
  }
  const scenes = value.map(item => withIdentity(storedSceneOf(item)));
  scenes.forEach((scene, index) => {
    if (scene.text.length > MAX_SCENE_TEXT_CHARS) {
      throw new StoryboardRuleError(
        'scene_too_long',
        `La escena ${index + 1} pasa de ${MAX_SCENE_TEXT_CHARS} caracteres.`,
      );
    }
  });
  if (new Set(scenes.map(scene => scene.id)).size !== scenes.length) {
    throw new StoryboardRuleError(
      'scene_ids_repeated',
      'Dos escenas tienen el mismo id.',
    );
  }
  return scenes;
}

/** One scene per narration paragraph, split the same way the render does. */
export function scenesFromNarration(text: string): StoryboardScene[] {
  return splitScriptIntoScenes(text)
    .slice(0, MAX_STORYBOARD_SCENES)
    .map(sceneText => withIdentity({ text: sceneText, backgroundId: null }));
}

/**
 * Brings new script text in: scene N keeps its id, image, history and settings
 * and only takes the new text; extra scenes start blank, missing ones go away.
 */
export function syncScenesWithNarration(
  previous: readonly StoryboardScene[],
  text: string,
): StoryboardScene[] {
  return scenesFromNarration(text).map((fresh, index) => {
    const kept = previous[index];
    return kept ? { ...kept, text: fresh.text } : fresh;
  });
}

/** Scenes the render can cut: those with text. */
export const filledScenes = (
  scenes: readonly StoryboardScene[],
): StoryboardScene[] => scenes.filter(scene => scene.text.trim().length > 0);
