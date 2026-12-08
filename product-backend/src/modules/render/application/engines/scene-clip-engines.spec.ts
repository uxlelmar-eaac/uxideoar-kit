import type { SceneClipTarget } from '../../domain/scene-clip-engine';
import type { AiVideoSpec } from '../../domain/scene-kind';
import { aiVideoPrompt, aiVideoStyleOf } from './scene-clip-engines';

const targetWith = (spec: AiVideoSpec): SceneClipTarget =>
  ({
    index: 0,
    kind: 'ai-video',
    spec,
    seconds: 8,
    stillAssetId: 1,
    narration: null,
    scene: { text: 'Un faro', imagePrompt: 'A lighthouse at dusk' },
  }) as unknown as SceneClipTarget;

describe('aiVideoStyleOf', () => {
  it('lets the visual style replace the default cinematic clip style', () => {
    expect(aiVideoStyleOf({ style: 'cinematic' }, 'animated-3d')).toBe('3d');
    expect(aiVideoStyleOf({ style: 'cinematic' }, null)).toBe('cinematic');
    expect(aiVideoStyleOf({ style: 'cinematic' }, 'anime')).toBe('cinematic');
  });

  it('never replaces a style the user picked', () => {
    expect(aiVideoStyleOf({ style: 'clay' }, 'animated-3d')).toBe('clay');
  });
});

describe('aiVideoPrompt', () => {
  it('adds the 3D motion language and clip style of animated-3d', () => {
    const prompt = aiVideoPrompt(
      targetWith({ style: 'cinematic' }),
      'media',
      'animated-3d',
    );
    expect(prompt).toContain('A lighthouse at dusk');
    expect(prompt).toContain('no lip-sync');
    expect(prompt.endsWith('Visual style: 3d.')).toBe(true);
    expect(prompt.toLowerCase()).not.toContain('pixar');
  });

  it('keeps the old prompt without a visual style', () => {
    const prompt = aiVideoPrompt(targetWith({ style: 'cinematic' }), 'media');
    expect(prompt).not.toContain('lip-sync');
    expect(prompt.endsWith('Visual style: cinematic.')).toBe(true);
  });
});
