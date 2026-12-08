import {
  BlockedComponentError,
  LICENSE_MANIFEST,
  assertComponentsUsable,
  isComponentUsable,
  licensedComponent,
} from './model-license.manifest';

describe('model licence manifest', () => {
  it('has one entry per id', () => {
    const ids = LICENSE_MANIFEST.map((component) => component.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('explains every conditional or blocked entry', () => {
    for (const component of LICENSE_MANIFEST) {
      if (component.verdict === 'allowed') continue;
      expect(component.conditions.length).toBeGreaterThan(0);
    }
  });

  it.each([
    'remotion',
    'hunyuan-video',
    'framepack',
    'open-sora-2',
    'stable-video-diffusion',
    'cogvideox-5b',
    'wav2lip',
    'insightface-models',
    'codeformer',
    'gimm-vfi',
    'wan2gp',
    'flux.1-kontext-dev',
    'flux.1-dev',
    'bria-rmbg-2.0',
  ])('keeps %s blocked', (id) => {
    expect(licensedComponent(id)?.verdict).toBe('blocked');
    expect(isComponentUsable(id, [id])).toBe(false);
  });

  it('runs the engines of the plan without opt-ins', () => {
    expect(() =>
      assertComponentsUsable(['revideo', 'rhubarb-lip-sync', 'manim-community', 'wan2.2-ti2v-5b', 'infinitetalk', 'rife-ncnn-vulkan']),
    ).not.toThrow();
  });

  it('runs the avatar pipeline without opt-ins', () => {
    expect(() =>
      assertComponentsUsable(['qwen-image-edit', 'flux.1-schnell', 'birefnet', 'rembg', 'u2net', 'isnet-general-use', 'dinov2-small']),
    ).not.toThrow();
  });

  it('needs an opt-in for conditional entries', () => {
    expect(isComponentUsable('ltx-2')).toBe(false);
    expect(isComponentUsable('ltx-2', ['ltx-2'])).toBe(true);
  });

  it('refuses unknown components', () => {
    expect(() => assertComponentsUsable(['some-new-model'])).toThrow(BlockedComponentError);
  });
});
