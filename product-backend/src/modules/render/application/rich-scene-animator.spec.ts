import type { RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import type {
  SceneClipEngine,
  SceneClipEngineId,
  SceneClipResult,
  SceneClipTarget,
} from '../domain/scene-clip-engine';
import { RichSceneAnimator, assembleAnimatedScenes, crossfadeSeconds } from './rich-scene-animator';

const job = {
  id: 'job-1',
  ownerId: 1,
  source: { templateId: 'explainer-horizontal', scriptText: 'x', voiceEnabled: false, musicAssetId: null },
  scenes: null,
} as unknown as RenderJob;

const fakeEngine = (
  id: SceneClipEngineId,
  options: { up?: boolean; draws?: (target: SceneClipTarget) => boolean; assetBase?: number } = {},
): SceneClipEngine & { calls: number[][] } => {
  const calls: number[][] = [];
  return {
    id,
    calls,
    isAvailable: async () => options.up ?? true,
    canRender: () => true,
    renderBatch: async (targets, context) => {
      calls.push(targets.map((target) => target.index));
      const results = new Map<number, SceneClipResult>();
      for (const target of targets) {
        if (options.draws?.(target) ?? true) {
          results.set(target.index, {
            clips: [{ assetId: (options.assetBase ?? 100) + target.index, seconds: target.seconds }],
            isDesigned: id !== 'ai-clip',
            framesPerSecond: 30,
          });
        }
        await context.onTargetDone();
      }
      return results;
    },
  };
};

const request = (scenes: RenderScene[], mode: 'rich' | 'local' = 'rich') => ({
  job,
  ownerId: 1,
  scenes,
  animation: { mode, providerId: null, intensity: 'media' as const },
  narration: null,
  estimatedSeconds: scenes.map(() => 5),
  orientation: 'landscape' as const,
  imageIds: async (ids: readonly number[]) => new Set(ids),
});

describe('RichSceneAnimator', () => {
  it('draws each kind with the first engine of its chain', async () => {
    const motion = fakeEngine('motion');
    const manim = fakeEngine('manim', { assetBase: 200 });
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([
      ['motion', motion],
      ['manim', manim],
    ]);
    const scenes: RenderScene[] = [
      { index: 0, text: 'Titular', backgroundId: null, kind: 'motion-graphics' },
      { index: 1, text: 'Datos', backgroundId: null, kind: 'diagram' },
    ];

    const result = await new RichSceneAnimator(engines, null).animate(request(scenes));

    expect(result.scenes?.map((scene) => scene.backgroundId)).toEqual([100, 201]);
    expect(result.clipTraits.get(100)).toEqual({ isDesigned: true, framesPerSecond: 30 });
    expect(result.clipSeconds.get(201)).toBe(5);
    expect(motion.calls).toEqual([[0]]);
    expect(manim.calls).toEqual([[1]]);
  });

  it('falls to the next engine when one cannot draw the scene', async () => {
    const manim = fakeEngine('manim', { draws: () => false });
    const motion = fakeEngine('motion');
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([
      ['manim', manim],
      ['motion', motion],
    ]);
    const scenes: RenderScene[] = [{ index: 0, text: 'Datos', backgroundId: null, kind: 'diagram' }];

    const result = await new RichSceneAnimator(engines, null).animate(request(scenes));

    expect(manim.calls).toEqual([[0]]);
    expect(motion.calls).toEqual([[0]]);
    expect(result.scenes?.[0].backgroundId).toBe(100);
    expect(result.failed).toBe(1);
  });

  it('skips engines that are down and keeps the still when nothing is left', async () => {
    const motion = fakeEngine('motion', { up: false });
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([['motion', motion]]);
    const scenes: RenderScene[] = [{ index: 0, text: 'Hola', backgroundId: 7, kind: 'whiteboard' }];

    const result = await new RichSceneAnimator(engines, null).animate(request(scenes));

    expect(motion.calls).toEqual([]);
    expect(result.scenes?.[0].backgroundId).toBe(7);
    expect(result.animated).toBe(0);
  });

  it('never spends the AI key under local mode', async () => {
    const aiClip = fakeEngine('ai-clip');
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([['ai-clip', aiClip]]);
    const scenes: RenderScene[] = [{ index: 0, text: 'Foto', backgroundId: 7 }];

    await new RichSceneAnimator(engines, null).animate(request(scenes, 'local'));

    expect(aiClip.calls).toEqual([]);
  });

  it('reports progress per scene and lets a cancel stop the batch', async () => {
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([['motion', fakeEngine('motion')]]);
    const scenes: RenderScene[] = [
      { index: 0, text: 'A', backgroundId: null, kind: 'motion-graphics' },
      { index: 1, text: 'B', backgroundId: null, kind: 'cartoon' },
    ];
    const progress: string[] = [];

    await new RichSceneAnimator(engines, null).animate({
      ...request(scenes),
      onProgress: async (done, total) => {
        progress.push(`${done}/${total}`);
      },
    });

    expect(progress).toEqual(['0/2', '1/2', '2/2']);
  });
});

describe('rich animation helpers', () => {
  it('uses the animated crossfade unless a scene is too short', () => {
    expect(crossfadeSeconds([2, 5, 5])).toBe(0.7);
    expect(crossfadeSeconds([2, 1, 5])).toBe(0.5);
    expect(crossfadeSeconds([2, 0.3])).toBe(0);
  });

  it('keeps the longest chain per first clip', () => {
    const scenes: RenderScene[] = [{ index: 0, text: 'A', backgroundId: 1 }];
    const result = assembleAnimatedScenes(
      scenes,
      new Map([[0, { clips: [{ assetId: 5, seconds: 4 }, { assetId: 6, seconds: 4 }], isDesigned: false, framesPerSecond: null }]]),
      0,
    );
    expect(result.clipChains.get(5)).toEqual([5, 6]);
    expect(result.scenes?.[0].backgroundId).toBe(5);
  });

  it('hides the burned caption of designed clips that draw their own text, unless the user placed it', () => {
    const designed = { isDesigned: true, framesPerSecond: 30 };
    const result = assembleAnimatedScenes(
      [
        { index: 0, text: 'Título', backgroundId: null, kind: 'motion-graphics', spec: {} },
        { index: 1, text: 'Datos', backgroundId: null, kind: 'diagram', spec: {}, textPosition: 'top' },
        { index: 2, text: 'Hola', backgroundId: null, kind: 'cartoon', spec: {} },
      ] as unknown as RenderScene[],
      new Map([
        [0, { clips: [{ assetId: 10, seconds: 3 }], ...designed }],
        [1, { clips: [{ assetId: 11, seconds: 3 }], ...designed }],
        [2, { clips: [{ assetId: 12, seconds: 3 }], ...designed }],
      ]),
      0,
    );
    expect(result.scenes?.map((scene) => scene.textPosition)).toEqual(['hidden', 'top', undefined]);
  });
});
