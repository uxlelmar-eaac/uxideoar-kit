import { upsertProjectArtifact } from '../api/studio-projects.api';
import { filledScenes, sceneToStored, type StudioScene } from './studioScene';

export type StudioScriptArtifactWrite = {
  readyKey: string;
  kind: string;
  textContent: string;
};

/** `scenes.json` for the scenes with text, with every still, prompt and setting. */
export function scenesArtifactWrite(
  scenes: readonly StudioScene[] | null,
): StudioScriptArtifactWrite | null {
  const filled = filledScenes(scenes);
  if (filled.length === 0) return null;
  return {
    readyKey: 'scenes.json',
    kind: 'json',
    textContent: JSON.stringify(filled.map(sceneToStored)),
  };
}

/** Pure payload builder for script / scenes stage markers. */
export function buildStudioScriptArtifactWrites(input: {
  scriptText: string;
  scenes: readonly StudioScene[] | null;
}): StudioScriptArtifactWrite[] {
  const writes: StudioScriptArtifactWrite[] = [];
  const scriptText = input.scriptText.trim();
  if (scriptText.length > 0) {
    writes.push({
      readyKey: 'script.md',
      kind: 'markdown',
      textContent: scriptText,
    });
  }
  const scenes = scenesArtifactWrite(input.scenes);
  if (scenes) writes.push(scenes);
  return writes;
}

/** Upserts script.md (and scenes.json when present) for stage progress. */
export async function persistStudioScriptArtifacts(
  projectId: string,
  input: {
    scriptText: string;
    scenes: readonly StudioScene[] | null;
  },
): Promise<void> {
  const writes = buildStudioScriptArtifactWrites(input);
  for (const write of writes) {
    await upsertProjectArtifact(projectId, write);
  }
}
