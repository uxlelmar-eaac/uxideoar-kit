import {
  MAX_SCENE_TEXT_CHARS,
  MAX_STORYBOARD_SCENES,
  StoryboardRuleError,
  assertStoryboardScenes,
  filledScenes,
  parseStoryboardScenes,
  scenesFromNarration,
  syncScenesWithNarration,
} from './storyboard';

const codeOf = (fn: () => unknown): string | null => {
  try {
    fn();
    return null;
  } catch (error) {
    return error instanceof StoryboardRuleError ? error.code : 'other';
  }
};

describe('storyboard domain', () => {
  it('gives every stored scene an id and keeps its image in the history', () => {
    const [scene] = parseStoryboardScenes([{ text: 'Hola', backgroundId: 7 }]);
    expect(scene.id).toEqual(expect.any(String));
    expect(scene.history).toEqual([7]);
  });

  it('reads malformed storage as no scenes', () => {
    expect(parseStoryboardScenes('nope')).toEqual([]);
    expect(parseStoryboardScenes(null)).toEqual([]);
  });

  it('rejects too many scenes, long texts and repeated ids', () => {
    const many = Array.from({ length: MAX_STORYBOARD_SCENES + 1 }, () => ({
      text: 'x',
      backgroundId: null,
    }));
    expect(codeOf(() => assertStoryboardScenes(many))).toBe('scenes_too_many');
    expect(
      codeOf(() =>
        assertStoryboardScenes([
          { text: 'x'.repeat(MAX_SCENE_TEXT_CHARS + 1) },
        ]),
      ),
    ).toBe('scene_too_long');
    expect(
      codeOf(() =>
        assertStoryboardScenes([
          { id: 'a', text: 'uno', backgroundId: null },
          { id: 'a', text: 'dos', backgroundId: null },
        ]),
      ),
    ).toBe('scene_ids_repeated');
    expect(codeOf(() => assertStoryboardScenes({}))).toBe('scenes_invalid');
  });

  it('splits narration into one scene per paragraph', () => {
    const scenes = scenesFromNarration('Primera parte.\n\nSegunda parte.');
    expect(scenes.map(scene => scene.text)).toEqual([
      'Primera parte.',
      'Segunda parte.',
    ]);
  });

  it('keeps images and ids by position when the script changes', () => {
    const [first] = parseStoryboardScenes([
      { id: 's1', text: 'Viejo', backgroundId: 3, motion: 'zoomIn' },
    ]);
    const synced = syncScenesWithNarration([first], 'Nuevo.\n\nOtra escena.');
    expect(synced[0]).toMatchObject({
      id: 's1',
      text: 'Nuevo.',
      backgroundId: 3,
      motion: 'zoomIn',
    });
    expect(synced[1]).toMatchObject({
      text: 'Otra escena.',
      backgroundId: null,
    });
  });

  it('leaves blank scenes out of what the render cuts', () => {
    const scenes = parseStoryboardScenes([
      { text: 'Algo', backgroundId: null },
      { text: '   ', backgroundId: null },
    ]);
    expect(filledScenes(scenes)).toHaveLength(1);
  });
});
