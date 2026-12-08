import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import {
  narrateScenes,
  readSceneTiming,
  sceneSecondsFor,
  voiceCacheKey,
  wantsSceneNarration,
} from './scene-narration';

const scenes: RenderScene[] = [
  { index: 0, text: 'Uno', backgroundId: null, voicePauseMs: 1000 },
  { index: 1, text: 'Dos', backgroundId: null, durationSeconds: 9 },
];

describe('scene narration', () => {
  it('only when a scene tunes its voice timing', () => {
    expect(wantsSceneNarration(scenes)).toBe(true);
    expect(
      wantsSceneNarration([{ index: 0, text: 'x', backgroundId: null }]),
    ).toBe(false);
  });

  it('holds pause, voice and breath, or the fixed length when longer', () => {
    expect(sceneSecondsFor(scenes[0], 2.2)).toBe(4);
    expect(sceneSecondsFor(scenes[1], 2.2)).toBe(9);
  });

  it('caches by voice and text', () => {
    expect(voiceCacheKey('a', 'x')).toBe(voiceCacheKey('a', 'x'));
    expect(voiceCacheKey('a', 'x')).not.toBe(voiceCacheKey('b', 'x'));
  });

  it('reads only new scenes and keeps the seconds for later steps', async () => {
    const root = await mkdtemp(join(tmpdir(), 'scene-voice-'));
    const jobDirectory = join(root, 'job-1');
    const synthesize = jest.fn(async (request: { outputPath: string }) => {
      await writeFile(request.outputPath, 'mp3');
      return {
        audioPath: request.outputPath,
        durationSeconds: 2,
        voiceId: 'v',
      };
    });
    const deps = {
      voiceEngine: { synthesize },
      runProcess: jest.fn(() => Promise.resolve()),
      probeDuration: () => Promise.resolve(2),
    };
    const job = {
      id: 'job-1',
      source: { voiceEnabled: true, voiceId: 'v' },
    } as unknown as RenderJob;
    const first = await narrateScenes(deps, job, jobDirectory, scenes);
    expect(first?.sceneSeconds).toEqual([4, 9]);
    expect(synthesize).toHaveBeenCalledTimes(2);
    await narrateScenes(deps, job, jobDirectory, [
      { ...scenes[0], voicePauseMs: 0 },
      scenes[1],
    ]);
    expect(synthesize).toHaveBeenCalledTimes(2);
    expect(await readSceneTiming(jobDirectory, 2)).toEqual([3, 9]);
    expect(
      JSON.parse(
        await readFile(join(jobDirectory, 'narration-scenes.json'), 'utf8'),
      ),
    ).toEqual([3, 9]);
  });
});
