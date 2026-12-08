import { describe, expect, it } from 'vitest';
import { parseStoredScenes } from './storedScenes';

describe('parseStoredScenes', () => {
  it('reads plain strings and scenes with a still', () => {
    expect(parseStoredScenes('["Uno","Dos"]')).toEqual([
      { text: 'Uno', backgroundId: null },
      { text: 'Dos', backgroundId: null },
    ]);
    expect(parseStoredScenes('[{"text":"Uno","backgroundId":4}]')).toEqual([
      { text: 'Uno', backgroundId: 4 },
    ]);
  });

  it('rejects anything that is not a list of scenes', () => {
    expect(parseStoredScenes('{}')).toBeNull();
    expect(parseStoredScenes('[]')).toBeNull();
    expect(parseStoredScenes('[{"x":1}]')).toBeNull();
    expect(parseStoredScenes('nope')).toBeNull();
  });
});

describe('voice pause', () => {
  it('keeps a voice pause within 0..4000 ms and sends it to the render', async () => {
    const { storedSceneOf } = await import('./studioScene');
    const { renderSceneOf } = await import('./build-render-job-payload');
    expect(storedSceneOf({ text: 'Hola', voicePauseMs: 9000 })?.voicePauseMs).toBe(4000);
    expect(storedSceneOf({ text: 'Hola', voicePauseMs: 'x' })?.voicePauseMs).toBeUndefined();
    expect(renderSceneOf({ id: 'a', text: ' Hola ', backgroundId: null, history: [], voicePauseMs: 0 }).voicePauseMs).toBe(0);
  });
});
