import { engineChainFor, hasEngineScenes, sceneKindOf, sceneNarrationStarts, sceneSpecOf } from './scene-clip-engine';
import { SceneSpecRuleError, assertSceneSpec, parseSceneSpec } from './scene-kind';

describe('scene clip engine chains', () => {
  it('always ends on the local move', () => {
    for (const kind of ['still', 'motion-graphics', 'cartoon', 'whiteboard', 'diagram', 'ai-video', 'avatar'] as const) {
      expect(engineChainFor(kind, 'rich').at(-1)).toBe('local');
    }
  });

  it('tries manim before the motion fallback for diagrams', () => {
    expect(engineChainFor('diagram', 'rich')).toEqual(['manim', 'motion', 'local']);
  });

  it('drops the AI clip engine under local mode', () => {
    expect(engineChainFor('still', 'local')).toEqual(['local']);
    expect(engineChainFor('ai-video', 'local')).toEqual(['gpu-video', 'local']);
  });

  it('reads a scene without kind as a still with defaults', () => {
    expect(sceneKindOf({})).toBe('still');
    expect(sceneSpecOf({ kind: 'cartoon' })).toMatchObject({ character: 'blob', action: 'talk' });
    expect(hasEngineScenes([{}, { kind: 'still' }])).toBe(false);
    expect(hasEngineScenes([{ kind: 'diagram' }])).toBe(true);
  });

  it('places each scene on the narration clock after the cover and the crossfades', () => {
    expect(sceneNarrationStarts(2, [4, 3, 5], 0.5)).toEqual([1.5, 5, 7.5]);
    expect(sceneNarrationStarts(0, [3], 0.7)).toEqual([0]);
  });
});

describe('scene specs', () => {
  it('fills the defaults of the kind', () => {
    expect(assertSceneSpec('motion-graphics', {})).toEqual({ layout: 'title' });
    expect(assertSceneSpec('diagram', { values: [1, 2] })).toEqual({ chart: 'bars', values: [1, 2] });
  });

  it('rejects specs that do not fit the kind', () => {
    expect(() => assertSceneSpec('cartoon', { character: 'dragon' })).toThrow(SceneSpecRuleError);
    expect(() => assertSceneSpec('motion-graphics', { bullets: ['a', 'b', 'c', 'd', 'e', 'f'] })).toThrow(SceneSpecRuleError);
  });

  it('reads a broken stored spec as the defaults', () => {
    expect(parseSceneSpec('whiteboard', { icons: ['nope'] })).toEqual({ handwriting: true });
  });
});
