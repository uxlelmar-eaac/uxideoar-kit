import { assertStoryboardInput, StoryboardRuleViolationError } from './render-storyboard';
import { parseStoredScenes } from './stored-scenes';

describe('parseStoredScenes', () => {
  it('reads plain strings', () => {
    expect(parseStoredScenes('["a","b"]')).toEqual([
      { text: 'a', backgroundId: null },
      { text: 'b', backgroundId: null },
    ]);
  });

  it('reads the { text, backgroundId } shape', () => {
    expect(parseStoredScenes('[{"text":"a","backgroundId":7}]')).toEqual([
      { text: 'a', backgroundId: 7 },
    ]);
  });

  it('reads v2 scenes and drops invalid settings', () => {
    const raw = JSON.stringify([
      {
        id: 's1',
        text: 'a',
        imagePrompt: 'un faro',
        backgroundId: 3,
        history: [1, 'x', 3],
        durationSeconds: 6,
        motion: 'panLeft',
        transition: 'spin',
        textPosition: 'top',
      },
    ]);
    expect(parseStoredScenes(raw)).toEqual([
      {
        id: 's1',
        text: 'a',
        imagePrompt: 'un faro',
        backgroundId: 3,
        history: [1, 3],
        durationSeconds: 6,
        motion: 'panLeft',
        textPosition: 'top',
      },
    ]);
  });

  it('returns null for missing, empty or broken JSON', () => {
    expect(parseStoredScenes(null)).toBeNull();
    expect(parseStoredScenes('[]')).toBeNull();
    expect(parseStoredScenes('not json')).toBeNull();
  });
});

describe('assertStoryboardInput scene settings', () => {
  it('keeps known settings', () => {
    const { scenes } = assertStoryboardInput([
      { text: 'a', motion: 'zoomOut', transition: 'dissolve', textPosition: 'hidden' },
    ]);
    expect(scenes[0]).toEqual({
      index: 0,
      text: 'a',
      backgroundId: null,
      motion: 'zoomOut',
      transition: 'dissolve',
      textPosition: 'hidden',
    });
  });

  it('rejects unknown settings', () => {
    expect(() => assertStoryboardInput([{ text: 'a', motion: 'spin' }])).toThrow(
      StoryboardRuleViolationError,
    );
  });
});
