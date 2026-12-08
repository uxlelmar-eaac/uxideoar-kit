import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findRenderTemplate } from '../domain/render-template';
import type { SceneAnimation } from '../domain/scene-animation';
import {
  buildSceneFilterArgs,
  type SceneFilterParams,
} from './ffmpeg-scene-filters';
import {
  sceneMontageArgs,
  shouldRenderInSegments,
} from './ffmpeg-scene-segments';
import { cachedSegment, segmentCacheKey } from './scene-segment-cache';

const local: SceneAnimation = {
  mode: 'local',
  providerId: null,
  intensity: 'media',
};

const paramsWith = (animation: SceneAnimation | null): SceneFilterParams => ({
  backgrounds: { pathFor: () => '/data/assets/1/scene.png' },
  narrationPath: '/data/render/job/narration.wav',
  sceneSeconds: [2, 6, 6],
  scenes: [
    { index: 0, text: 'Portada', backgroundId: null },
    { index: 1, text: 'Uno', backgroundId: 7 },
    { index: 2, text: 'Dos', backgroundId: 8 },
  ],
  template: findRenderTemplate('explainer-horizontal')!,
  videoPath: '/data/render/job/video.base.mp4',
  animation,
});

/** Stands in for ffmpeg: writes the last argument, or fails when `failOn` says so. */
const fakeFfmpeg = (calls: string[][], failOn?: () => boolean) =>
  jest.fn(async (_command: string, args: readonly string[]) => {
    calls.push([...args]);
    if (failOn?.()) throw new Error('ffmpeg exited with code null');
    await writeFile(args[args.length - 1], 'segment-bytes');
  });

describe('segmentCacheKey', () => {
  it('reads inputs by content, so the same frame in another job folder keys the same', async () => {
    const root = await mkdtemp(join(tmpdir(), 'segment-key-'));
    await writeFile(join(root, 'job-a.png'), 'frame');
    await writeFile(join(root, 'job-b.png'), 'frame');
    await writeFile(join(root, 'other.png'), 'another frame');
    const key = (path: string) =>
      segmentCacheKey(['-y', '-i', path, '-t', '6', 'out.mp4']);
    expect(await key(join(root, 'job-a.png'))).toBe(
      await key(join(root, 'job-b.png')),
    );
    expect(await key(join(root, 'job-a.png'))).not.toBe(
      await key(join(root, 'other.png')),
    );
  });
});

describe('cachedSegment', () => {
  it('encodes a scene once and never keeps a half-written one', async () => {
    const cache = await mkdtemp(join(tmpdir(), 'segment-cache-'));
    const build = (outputPath: string) => [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=black',
      outputPath,
    ];
    const failing = jest.fn(() => Promise.reject(new Error('killed')));
    await expect(cachedSegment(cache, build, failing)).rejects.toThrow(
      'killed',
    );
    expect(await readdir(cache)).toEqual([]);

    const run = jest.fn(async (args: readonly string[]) =>
      writeFile(args[args.length - 1], 'ok'),
    );
    expect((await cachedSegment(cache, build, run)).isReused).toBe(false);
    expect((await cachedSegment(cache, build, run)).isReused).toBe(true);
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('sceneMontageArgs', () => {
  it('keeps plain stills in one command, as before', async () => {
    const params = paramsWith(null);
    expect(shouldRenderInSegments(params)).toBe(false);
    const run = jest.fn();
    expect(
      await sceneMontageArgs(params, { cacheDirectory: tmpdir(), run }),
    ).toEqual(buildSceneFilterArgs(params));
    expect(run).not.toHaveBeenCalled();
  });

  it('encodes animated scenes one by one and joins them with the narration', async () => {
    const cacheDirectory = await mkdtemp(join(tmpdir(), 'segment-montage-'));
    const calls: string[][] = [];
    const progress: string[] = [];
    const montageArgs = await sceneMontageArgs(paramsWith(local), {
      cacheDirectory,
      run: fakeFfmpeg(calls),
      onSceneDone: (done, total) => {
        progress.push(`${done}/${total}`);
        return Promise.resolve();
      },
    });
    expect(calls).toHaveLength(3);
    for (const segment of calls) {
      expect(segment.filter(arg => arg === '-i')).toHaveLength(1);
      expect(segment).toContain('-an');
    }
    expect(progress).toEqual(['1/3', '2/3', '3/3']);
    const graph = montageArgs[montageArgs.indexOf('-filter_complex') + 1];
    expect(graph).toContain('xfade');
    expect(montageArgs).toContain('/data/render/job/narration.wav');
    expect(montageArgs[montageArgs.length - 1]).toBe('/data/render/job/video.base.mp4');
  });

  it('keeps the scenes done before a failure, and the retry starts at the missing one', async () => {
    const cacheDirectory = await mkdtemp(join(tmpdir(), 'segment-resume-'));
    const calls: string[][] = [];
    // The second scene dies once, as the montage of 21-11 did.
    let failuresLeft = 1;
    const failOnSecondScene = () => calls.length === 2 && failuresLeft-- > 0;
    await expect(
      sceneMontageArgs(paramsWith(local), {
        cacheDirectory,
        run: fakeFfmpeg(calls, failOnSecondScene),
      }),
    ).rejects.toThrow('code null');
    expect(calls).toHaveLength(2);

    const retryCalls: string[][] = [];
    await sceneMontageArgs(paramsWith(local), {
      cacheDirectory,
      run: fakeFfmpeg(retryCalls),
    });
    expect(retryCalls).toHaveLength(2);
  });
});
