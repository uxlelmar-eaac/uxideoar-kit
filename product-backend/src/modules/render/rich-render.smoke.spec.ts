/**
 * End-to-end smoke of a mixed rich render: real sidecars (motion, and manim
 * when `MANIM_RENDERER_URL` is set), the real chain animator and the real
 * FFmpeg engine; only the database is replaced by an in-memory clip store.
 *
 *   RENDER_SMOKE=1 MOTION_RENDERER_URL=http://127.0.0.1:4100 npx jest rich-render.smoke
 *
 * `RENDER_SMOKE_OUT=/path/video.mp4` keeps the composed video to watch it.
 */
import { execFileSync } from 'node:child_process';
import { copyFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createManimEngine, createMotionEngine } from './application/engines/scene-clip-engines';
import type { SidecarClipStore } from './application/engines/sidecar-clip.store';
import { RichSceneAnimator } from './application/rich-scene-animator';
import { estimatedSceneSeconds } from './application/scene-animator';
import { createQueuedRenderJob } from './domain/render-job.rules';
import { assertStoryboardInput } from './domain/render-storyboard';
import type { SceneClipEngine, SceneClipEngineId } from './domain/scene-clip-engine';
import { FfmpegRenderEngine } from './infrastructure/ffmpeg-render-engine';

const enabled = process.env.RENDER_SMOKE === '1' && Boolean(process.env.MOTION_RENDERER_URL);
const STILL_ID = 500;

/** `scene_clips` and the library, in memory: clips are files in the workspace. */
const memoryStore = (directory: string) => {
  const paths = new Map<number, string>();
  let nextId = 1000;
  const store = {
    cached: () => Promise.resolve(null),
    begin: () => Promise.resolve({ rowId: `row-${nextId}`, resumeJobId: null }),
    remember: () => Promise.resolve(),
    save: async (_rowId: string, _ownerId: number, bytes: Buffer, name: string, _prompt: string, seconds: number) => {
      const assetId = nextId++;
      const path = join(directory, `${assetId}-${name}`);
      await writeFile(path, bytes);
      paths.set(assetId, path);
      return { assetId, seconds };
    },
    fail: (_rowId: string, message: string) => Promise.reject(new Error(message)),
    stillOf: () => Promise.resolve(null),
  };
  return { store: store as unknown as SidecarClipStore, paths };
};

const probeSeconds = (path: string): number =>
  Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).toString());

(enabled ? describe : describe.skip)('rich render smoke (real sidecars and FFmpeg)', () => {
  let directory = '';

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'rich-smoke-'));
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc2=s=1280x720', '-frames:v', '1', join(directory, 'still.png')]);
  });

  afterAll(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it('draws engine scenes, keeps the still local and composes one video of the planned length', async () => {
    const { store, paths } = memoryStore(directory);
    const engines = new Map<SceneClipEngineId, SceneClipEngine>([
      ['motion', createMotionEngine(store)],
      ['manim', createManimEngine(store)],
    ]);
    const scenes = assertStoryboardInput([
      { text: 'Animación real de escenas', kind: 'motion-graphics', spec: { layout: 'title' }, durationSeconds: 3 },
      {
        text: 'Las ventas subieron 40% en 2024 y 65% en 2025',
        kind: 'diagram',
        spec: { chart: 'bars', labels: ['2024', '2025'], values: [40, 65], unit: '%' },
        durationSeconds: 4,
      },
      { text: 'Un personaje lo cuenta', kind: 'cartoon', spec: { character: 'robot', action: 'wave' }, durationSeconds: 3 },
      { text: 'Y la foto se mueve en local', backgroundId: STILL_ID, durationSeconds: 3 },
    ]).scenes;
    const job = {
      ...createQueuedRenderJob({
        id: 'smoke-1',
        organizationId: null,
        scenes,
        source: {
          templateId: 'explainer-horizontal',
          scriptText: scenes.map((scene) => scene.text).join('\n\n'),
          voiceEnabled: false,
          musicAssetId: null,
          animation: { mode: 'rich', providerId: null, intensity: 'media' },
        },
        nowIso: new Date().toISOString(),
      }),
      ownerId: 1,
    };

    const animated = await new RichSceneAnimator(engines, null).animate({
      job,
      ownerId: 1,
      scenes,
      animation: { mode: 'rich', providerId: null, intensity: 'media' },
      narration: null,
      estimatedSeconds: estimatedSceneSeconds(scenes),
      orientation: 'landscape',
      imageIds: (ids) => Promise.resolve(new Set(ids)),
    });
    expect(animated.animated).toBe(3);
    expect(animated.failed).toBe(0);
    expect(animated.scenes?.[3].backgroundId).toBe(STILL_ID);

    const engine = new FfmpegRenderEngine().configure({ workspaceRoot: directory });
    const artifacts = await engine.render({ ...job, scenes: animated.scenes ?? scenes }, undefined, {
      pathFor: (assetId) => (assetId === STILL_ID ? join(directory, 'still.png') : (paths.get(assetId) ?? null)),
      clipSecondsFor: (assetId) => animated.clipSeconds.get(assetId) ?? null,
      clipChainFor: (assetId) => animated.clipChains.get(assetId) ?? null,
      clipTraitsFor: (assetId) => animated.clipTraits.get(assetId) ?? null,
    });
    const video = artifacts.find((artifact) => artifact.kind === 'VIDEO');
    expect(video).toBeDefined();
    const videoPath = join(directory, job.id, video!.relativePath);
    const seconds = probeSeconds(videoPath);
    expect(seconds).toBeGreaterThan(11);
    expect(seconds).toBeLessThan(14);
    if (process.env.RENDER_SMOKE_OUT) await copyFile(videoPath, process.env.RENDER_SMOKE_OUT);
  }, 300_000);
});
