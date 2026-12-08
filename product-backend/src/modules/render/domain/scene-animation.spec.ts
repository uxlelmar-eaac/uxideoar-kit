import {
  allocateShots,
  assertAnimation,
  continuousMotions,
  defaultAnimation,
  maxAiClips,
  motionsOppose,
  planShots,
  parseAnimation,
  sceneMotionPrompt,
  SceneAnimationRuleError,
} from './scene-animation';

describe('scene animation settings', () => {
  it('fills the defaults and rejects unknown values', () => {
    expect(assertAnimation({ mode: 'ai' })).toEqual({ mode: 'ai', providerId: null, intensity: 'media' });
    expect(() => assertAnimation({ mode: 'ai', providerId: 'openai' })).toThrow(SceneAnimationRuleError);
    expect(() => assertAnimation({ mode: 'cine' })).toThrow(SceneAnimationRuleError);
  });

  it('reads a malformed stored value as not set', () => {
    expect(parseAnimation(null)).toBeNull();
    expect(parseAnimation({ mode: 'cine' })).toBeNull();
    expect(parseAnimation({ mode: 'local', intensity: 'alta' })).toEqual({
      mode: 'local',
      providerId: null,
      intensity: 'alta',
    });
  });

  it('caps the AI clips with the environment, defaulting to twelve', () => {
    expect(maxAiClips(undefined)).toBe(12);
    expect(maxAiClips('')).toBe(12);
    expect(maxAiClips('abc')).toBe(12);
    expect(maxAiClips('0')).toBe(0);
    expect(maxAiClips('4')).toBe(4);
  });
});

describe('defaultAnimation', () => {
  it('animates with AI when a video provider is connected, locally otherwise', () => {
    expect(defaultAnimation(['gemini'])).toEqual({ mode: 'ai', providerId: null, intensity: 'media' });
    expect(defaultAnimation([])).toEqual({ mode: 'local', providerId: null, intensity: 'media' });
    expect(defaultAnimation(['openai']).mode).toBe('local');
  });
});

describe('continuousMotions', () => {
  it('keeps a move the user chose', () => {
    expect(continuousMotions(['panLeft'], 'alta')).toEqual(['panLeft']);
    expect(continuousMotions([undefined, undefined, undefined, 'fijo'], 'media')[3]).toBe('fijo');
  });

  it('gives neighbours on auto different moves that never travel against each other', () => {
    const moves = continuousMotions(Array.from({ length: 12 }, () => 'auto' as const), 'media');
    expect(new Set(moves.slice(0, 6)).size).toBe(6);
    expect(moves).not.toContain('handheld');
    for (let index = 1; index < moves.length; index += 1) {
      expect(moves[index]).not.toBe(moves[index - 1]);
      expect(motionsOppose(moves[index - 1], moves[index])).toBe(false);
    }
    expect(continuousMotions(Array.from({ length: 7 }, () => undefined), 'alta')).toContain('handheld');
  });

  it('follows an explicit move instead of turning around', () => {
    const [, next] = continuousMotions(['panLeft', undefined], 'media');
    expect(motionsOppose('panLeft', next)).toBe(false);
    const [, afterOut] = continuousMotions(['zoomOut', undefined], 'media');
    expect(afterOut).not.toBe('zoomIn');
  });
});

describe('shots', () => {
  it('splits a long scene into even shots a clip can cover', () => {
    expect(planShots(18)).toEqual([9, 9]);
    expect(planShots(25)).toEqual([9, 9, 9]);
    expect(planShots(6)).toEqual([6]);
    expect(planShots(2)).toEqual([4]);
  });

  it('stretches each shot when fewer are allowed', () => {
    expect(planShots(25, 1)).toEqual([10]);
    expect(planShots(25, 0)).toEqual([]);
  });

  it('gives every scene a shot before lengthening the long ones', () => {
    expect(allocateShots([18, 6, 25], 3)).toEqual([[10], [6], [10]]);
    expect(allocateShots([18, 6, 25], 5)).toEqual([[9, 9], [6], [10, 10]]);
    expect(allocateShots([18, 6], 1)).toEqual([[10], []]);
  });
});

describe('sceneMotionPrompt', () => {
  it('describes the still, the camera and forbids text', () => {
    const prompt = sceneMotionPrompt(
      { text: 'Texto narrado', imagePrompt: 'A lighthouse at dusk', motion: 'zoomOut' },
      'alta',
    );
    expect(prompt).toContain('A lighthouse at dusk');
    expect(prompt).not.toContain('Texto narrado');
    expect(prompt).toContain('dolly out');
    expect(prompt).toContain('No text');
  });

  it('adds the motion language of the visual style', () => {
    const prompt = sceneMotionPrompt({ text: 'Un faro' }, 'media', {
      motionStyle: 'Squash and stretch.',
    });
    expect(prompt).toContain('Squash and stretch.');
    expect(sceneMotionPrompt({ text: 'Un faro' }, 'media')).not.toContain(
      'Squash',
    );
  });

  it('falls back to the narration without an image prompt', () => {
    expect(sceneMotionPrompt({ text: 'Un faro' }, 'suave')).toContain('Un faro');
  });

  it('asks for the action and ties the shot to the one before', () => {
    const first = sceneMotionPrompt(
      { text: 'Un faro', action: 'the waves crash on the rocks' },
      'media',
      { previous: { text: 'A ship at sea' } },
    );
    expect(first).toContain('Action: the waves crash on the rocks.');
    expect(first).toContain('It follows a shot of A ship at sea');
    const next = sceneMotionPrompt({ text: 'Un faro' }, 'media', { continuation: true });
    expect(next).toContain('last frame of the previous shot');
    expect(next).not.toContain('It follows');
    expect(next).not.toContain('Action:');
  });
});
