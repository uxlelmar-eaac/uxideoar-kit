import {
  MAX_SCENES,
  newScene,
  scenesFromScript,
  type StoredScene,
  type StudioScene,
} from './studioScene';

/** `null` means the script is still one block, not split into scenes. */
export type ScenesState = StudioScene[] | null;

export type ScenesAction =
  | { type: 'replace'; scenes: ScenesState }
  | { type: 'splitFromScript'; script: string }
  | { type: 'add'; afterId?: string }
  | { type: 'remove'; id: string }
  | { type: 'reorder'; from: number; to: number }
  | { type: 'update'; id: string; patch: Partial<Omit<StudioScene, 'id' | 'history'>> }
  | { type: 'split'; id: string; at: number }
  | { type: 'mergeWithNext'; id: string }
  | { type: 'duplicate'; id: string }
  | { type: 'setBackground'; id: string; assetId: number | null }
  | { type: 'addVariants'; id: string; assetIds: number[] }
  | { type: 'distributePhotos'; assetIds: number[] }
  | { type: 'applyImages'; scenes: readonly StoredScene[] };

const withHistory = (history: number[], assetIds: readonly number[]): number[] => [
  ...history,
  ...assetIds.filter((id, index) => !history.includes(id) && assetIds.indexOf(id) === index),
];

const indexOf = (scenes: StudioScene[], id: string): number =>
  scenes.findIndex(scene => scene.id === id);

/** A copy of the scene without its identity (and optionally its length). */
const settingsOf = (scene: StudioScene, keepDuration: boolean): Partial<StudioScene> => {
  const copy: Partial<StudioScene> = { ...scene, history: [...scene.history] };
  delete copy.id;
  if (!keepDuration) delete copy.durationSeconds;
  return copy;
};

/**
 * Every edit moves the whole scene, so its still, length and settings never
 * drift to a neighbour when scenes are reordered, split or removed.
 */
export function scenesReducer(state: ScenesState, action: ScenesAction): ScenesState {
  if (action.type === 'replace') return action.scenes;
  if (action.type === 'splitFromScript') return scenesFromScript(action.script);
  if (state === null) return state;

  switch (action.type) {
    case 'add': {
      if (state.length >= MAX_SCENES) return state;
      const at = action.afterId ? indexOf(state, action.afterId) + 1 : state.length;
      const next = [...state];
      next.splice(at <= 0 ? state.length : at, 0, newScene());
      return next;
    }
    case 'remove': {
      if (state.length <= 1) return state;
      return state.filter(scene => scene.id !== action.id);
    }
    case 'reorder': {
      const { from, to } = action;
      if (from === to || from < 0 || to < 0 || from >= state.length || to >= state.length) {
        return state;
      }
      const next = [...state];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    }
    case 'update':
      return state.map(scene => (scene.id === action.id ? { ...scene, ...action.patch } : scene));
    case 'split': {
      const index = indexOf(state, action.id);
      if (index < 0 || state.length >= MAX_SCENES) return state;
      const scene = state[index];
      const head = scene.text.slice(0, action.at).trim();
      const tail = scene.text.slice(action.at).trim();
      if (!head || !tail) return state;
      const next = [...state];
      next.splice(index, 1, { ...scene, text: head }, newScene({ ...settingsOf(scene, false), text: tail }));
      return next;
    }
    case 'mergeWithNext': {
      const index = indexOf(state, action.id);
      if (index < 0 || index >= state.length - 1) return state;
      const scene = state[index];
      const following = state[index + 1];
      const merged: StudioScene = {
        ...scene,
        text: [scene.text.trim(), following.text.trim()].filter(Boolean).join(' '),
        backgroundId: scene.backgroundId ?? following.backgroundId,
        history: withHistory(scene.history, following.history),
        durationSeconds:
          scene.durationSeconds !== undefined && following.durationSeconds !== undefined
            ? Math.min(30, scene.durationSeconds + following.durationSeconds)
            : undefined,
      };
      const next = [...state];
      next.splice(index, 2, merged);
      return next;
    }
    case 'duplicate': {
      const index = indexOf(state, action.id);
      if (index < 0 || state.length >= MAX_SCENES) return state;
      const next = [...state];
      next.splice(index + 1, 0, newScene(settingsOf(state[index], true)));
      return next;
    }
    case 'setBackground':
      return state.map(scene =>
        scene.id === action.id
          ? {
              ...scene,
              backgroundId: action.assetId,
              history:
                action.assetId === null ? scene.history : withHistory(scene.history, [action.assetId]),
            }
          : scene,
      );
    case 'addVariants':
      if (action.assetIds.length === 0) return state;
      return state.map(scene =>
        scene.id === action.id
          ? {
              ...scene,
              backgroundId: action.assetIds[0],
              history: withHistory(scene.history, action.assetIds),
            }
          : scene,
      );
    case 'distributePhotos':
      if (action.assetIds.length === 0) return state;
      return state.map((scene, index) => {
        const assetId = action.assetIds[index % action.assetIds.length];
        return { ...scene, backgroundId: assetId, history: withHistory(scene.history, [assetId]) };
      });
    case 'applyImages': {
      const painted = new Map(
        action.scenes.filter(scene => scene.id).map(scene => [scene.id as string, scene]),
      );
      return state.map(scene => {
        const match = painted.get(scene.id);
        if (!match || match.backgroundId === null) return scene;
        return {
          ...scene,
          backgroundId: match.backgroundId,
          history: withHistory(scene.history, [...(match.history ?? []), match.backgroundId]),
        };
      });
    }
    default:
      return state;
  }
}
