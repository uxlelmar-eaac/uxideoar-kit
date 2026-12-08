import {
  MAX_SCENES,
  MAX_SCENE_LENGTH,
  StoryboardRuleViolationError,
  assertStoryboardInput,
  buildStoryboard,
  splitScriptIntoScenes,
  storyboardToScript,
} from './render-storyboard';

describe('splitScriptIntoScenes', () => {
  it('turns each paragraph into one scene', () => {
    expect(splitScriptIntoScenes('Uno.\n\nDos.\n\nTres.')).toEqual(['Uno.', 'Dos.', 'Tres.']);
  });

  it('joins wrapped lines inside a paragraph and ignores blank runs', () => {
    expect(splitScriptIntoScenes('Una frase que\nsigue.\n\n\n\nOtra.')).toEqual([
      'Una frase que sigue.',
      'Otra.',
    ]);
  });

  it('keeps a single-paragraph script as one scene', () => {
    expect(splitScriptIntoScenes('Todo en uno.')).toEqual(['Todo en uno.']);
  });

  it('merges the tail instead of dropping scenes beyond the cap', () => {
    const script = Array.from({ length: MAX_SCENES + 5 }, (_, i) => `Idea ${i}.`).join('\n\n');
    const scenes = splitScriptIntoScenes(script);
    expect(scenes).toHaveLength(MAX_SCENES);
    expect(scenes[MAX_SCENES - 1]).toContain(`Idea ${MAX_SCENES}`);
    expect(scenes[MAX_SCENES - 1]).toContain(`Idea ${MAX_SCENES + 4}`);
  });
});

describe('buildStoryboard', () => {
  it('numbers the scenes from zero and leaves the background to the template', () => {
    const storyboard = buildStoryboard('Uno.\n\nDos.');
    expect(storyboard.scenes).toEqual([
      { index: 0, text: 'Uno.', backgroundId: null },
      { index: 1, text: 'Dos.', backgroundId: null },
    ]);
  });

  it('refuses an empty script', () => {
    expect(() => buildStoryboard('   \n\n  ')).toThrow(StoryboardRuleViolationError);
  });
});

describe('assertStoryboardInput', () => {
  it('accepts scenes with text and an optional background', () => {
    expect(
      assertStoryboardInput([{ text: ' Primera ' }, { text: 'Segunda', backgroundId: 4 }]),
    ).toEqual({
      scenes: [
        { index: 0, text: 'Primera', backgroundId: null },
        { index: 1, text: 'Segunda', backgroundId: 4 },
      ],
    });
  });

  it('rejects an empty list, an empty scene and an oversized one', () => {
    expect(() => assertStoryboardInput([])).toThrow(/al menos una escena/);
    expect(() => assertStoryboardInput([{ text: '   ' }])).toThrow(/no tiene texto/);
    expect(() => assertStoryboardInput([{ text: 'x'.repeat(MAX_SCENE_LENGTH + 1) }])).toThrow(
      /pasa de 600/,
    );
  });

  it('rejects more scenes than the cap', () => {
    const scenes = Array.from({ length: MAX_SCENES + 1 }, () => ({ text: 'Algo.' }));
    expect(() => assertStoryboardInput(scenes)).toThrow(/24 escenas/);
  });

  it('keeps a duration from 1 to 30 seconds and rejects the rest', () => {
    expect(assertStoryboardInput([{ text: 'Hola', durationSeconds: 7 }]).scenes[0]).toEqual({
      index: 0,
      text: 'Hola',
      backgroundId: null,
      durationSeconds: 7,
    });
    expect(() => assertStoryboardInput([{ text: 'Hola', durationSeconds: 0 }])).toThrow(/1/);
    expect(() => assertStoryboardInput([{ text: 'Hola', durationSeconds: 31 }])).toThrow(/30/);
  });
});

describe('storyboardToScript', () => {
  it('rebuilds the narration with one paragraph per scene', () => {
    expect(storyboardToScript(buildStoryboard('Uno.\n\nDos.'))).toBe('Uno.\n\nDos.');
  });
});
