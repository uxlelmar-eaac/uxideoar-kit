import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RenderJob } from '../domain/render-job.type';
import type { AssetBackgrounds } from '../infrastructure/asset-backgrounds';
import type { NarrationPrepass } from './narration-prepass';
import type { SceneAnimator } from './scene-animator';
import { SceneClipPrefetch } from './scene-clip-prefetch';

const job = {
  id: 'prefetch-1',
  ownerId: 7,
  source: { templateId: 'explainer-horizontal', scriptText: 'Hola.', narrationAssetId: null },
  scenes: [{ text: 'Hola.', backgroundId: null }],
} as unknown as RenderJob;

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

describe('SceneClipPrefetch', () => {
  beforeAll(async () => {
    process.env.RENDER_WORKSPACE_DIR = await mkdtemp(join(tmpdir(), 'prefetch-'));
  });

  const build = (needsVoice: boolean) => {
    let finish: () => void = () => undefined;
    const animator = {
      needsNarrationFirst: jest.fn(() => needsVoice),
      animate: jest.fn(
        () => new Promise((resolve) => (finish = () => resolve({ animated: 1, failed: 0 }))),
      ),
    };
    const prepared = { wavPath: '/tmp/n.wav', durationSeconds: 3 };
    const prepass = { prepare: jest.fn(() => Promise.resolve(prepared)) };
    const backgrounds = { musicPathFor: jest.fn(() => Promise.resolve(null)) };
    const prefetch = new SceneClipPrefetch(
      animator as unknown as SceneAnimator,
      backgrounds as unknown as AssetBackgrounds,
      prepass as unknown as NarrationPrepass,
    );
    return { prefetch, animator, prepass, prepared, finish: () => finish() };
  };

  it('narrates first, then animates the draft job once per key', async () => {
    const { prefetch, animator, prepass, prepared, finish } = build(true);
    expect(prefetch.start('v1:explainer-horizontal', job)).toBe(true);
    expect(prefetch.start('v1:explainer-horizontal', job)).toBe(false);
    expect(prefetch.isRunning('v1:')).toBe(true);
    await settle();
    expect(prepass.prepare).toHaveBeenCalledWith(job, job.scenes, null, expect.any(AbortSignal));
    expect(animator.animate).toHaveBeenCalledWith(job, undefined, prepared, expect.any(AbortSignal));
    finish();
    await settle();
    expect(prefetch.isRunning('v1:')).toBe(false);
  });

  it('skips the voice when no scene needs it', async () => {
    const { prefetch, animator, prepass, finish } = build(false);
    prefetch.start('v2:a', job);
    await settle();
    expect(prepass.prepare).not.toHaveBeenCalled();
    expect(animator.animate).toHaveBeenCalledWith(job, undefined, null, expect.any(AbortSignal));
    finish();
    await settle();
  });
});
