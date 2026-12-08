import { describe, expect, it } from 'vitest';
import { buildStudioScriptArtifactWrites } from './persistStudioScriptArtifacts';
import { parseStoredScenes } from './storedScenes';
import { sceneFromStored, type StudioScene } from './studioScene';

const scene = (patch: Partial<StudioScene>): StudioScene => ({
  id: 'x',
  text: '',
  backgroundId: null,
  history: [],
  ...patch,
});

describe('buildStudioScriptArtifactWrites', () => {
  it('writes script.md when script text is present', () => {
    expect(
      buildStudioScriptArtifactWrites({
        scriptText: '  Hola mundo  ',
        scenes: null,
      }),
    ).toEqual([
      {
        readyKey: 'script.md',
        kind: 'markdown',
        textContent: 'Hola mundo',
      },
    ]);
  });

  it('adds scenes.json for filled scenes only', () => {
    const writes = buildStudioScriptArtifactWrites({
      scriptText: 'Guion',
      scenes: [scene({ id: 'a', text: ' Escena 1 ' }), scene({ id: 'b' }), scene({ id: 'c', text: 'Escena 2' })],
    });
    expect(writes[1]).toEqual({
      readyKey: 'scenes.json',
      kind: 'json',
      textContent: JSON.stringify([
        { text: 'Escena 1', backgroundId: null, id: 'a' },
        { text: 'Escena 2', backgroundId: null, id: 'c' },
      ]),
    });
  });

  it('round-trips stills, prompts, durations and settings', () => {
    const original = scene({
      id: 'a',
      text: 'Uno',
      imagePrompt: 'un faro',
      backgroundId: 5,
      history: [3, 5],
      durationSeconds: 7,
      motion: 'zoomOut',
      transition: 'wipe',
      textPosition: 'bottom',
    });
    const [, write] = buildStudioScriptArtifactWrites({ scriptText: 'Uno', scenes: [original] });
    const restored = parseStoredScenes(write.textContent)!.map(sceneFromStored);
    expect(restored).toEqual([original]);
  });

  it('skips empty script and empty scenes', () => {
    expect(
      buildStudioScriptArtifactWrites({ scriptText: '  ', scenes: [scene({ text: '  ' })] }),
    ).toEqual([]);
  });
});
