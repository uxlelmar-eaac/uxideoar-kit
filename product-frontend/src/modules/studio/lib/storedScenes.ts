import { storedSceneOf, type StoredScene } from './studioScene';

export type { StoredScene };

/**
 * Reads `scenes.json` in any shape: plain strings, `{ text, backgroundId }`
 * or full scenes with prompt, history and settings.
 */
export function parseStoredScenes(raw: string): StoredScene[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const scenes: StoredScene[] = [];
    for (const item of parsed) {
      const scene = storedSceneOf(item);
      if (!scene) return null;
      scenes.push(scene);
    }
    return scenes;
  } catch {
    return null;
  }
}
