import type { SceneActions } from '../hooks/useScenesState';
import { scenesToScript, type StudioScene } from './studioScene';

/** Split the script into scenes and merge it back; every other edit goes through `sceneActions`. */
export function sceneEditHandlers(state: {
  scenes: StudioScene[] | null;
  trimmedScript: string;
  actions: SceneActions;
  setScriptText: (text: string) => void;
}) {
  return {
    sceneActions: state.actions,
    onSplitScenes: () => state.actions.splitFromScript(state.trimmedScript),
    onMergeScenes: () => {
      if (state.scenes === null) return;
      state.setScriptText(scenesToScript(state.scenes));
      state.actions.replace(null);
    },
  };
}
