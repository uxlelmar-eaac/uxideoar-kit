import { RENDER_JOB_STATUS, type RenderJob } from '../domain/render-job.type';
import type { SceneAnimation } from '../domain/scene-animation';
import { clipPromptHash, orientationOfFrame, SceneAnimator } from './scene-animator';

interface ClipRow {
  id: string;
  ownerId: number;
  sourceAssetId: number;
  providerId: string;
  promptHash: string;
  aspect: string;
  status: string;
  clipAssetId: number | null;
  seconds: number | null;
  error: string | null;
}

const ai: SceneAnimation = { mode: 'ai', providerId: null, intensity: 'media' };

const jobWith = (
  animation: SceneAnimation | null,
  backgrounds: (number | null)[],
  durationSeconds = 6,
): RenderJob => ({
  id: 'job-1',
  organizationId: null,
  ownerId: 1,
  status: RENDER_JOB_STATUS.RUNNING,
  source: {
    templateId: 'explainer-horizontal',
    scriptText: 'Guion.',
    voiceEnabled: false,
    musicAssetId: null,
    animation,
  },
  scenes: backgrounds.map((backgroundId, index) => ({
    index,
    text: `Escena ${index}`,
    backgroundId,
    durationSeconds,
  })),
  styleId: null,
  studioProjectId: null,
  artifacts: [],
  failureReason: null,
  progress: 0,
  stage: 'queued',
  createdAt: '2026-11-13T00:00:00.000Z',
  updatedAt: '2026-11-13T00:00:00.000Z',
});

const buildPrisma = (images: number[], library: number[] = []) => {
  const clips: ClipRow[] = [];
  const keyOf = (row: Pick<ClipRow, 'sourceAssetId' | 'providerId' | 'promptHash' | 'aspect'>) =>
    `${row.sourceAssetId}|${row.providerId}|${row.promptHash}|${row.aspect}`;
  const find = (key: Pick<ClipRow, 'sourceAssetId' | 'providerId' | 'promptHash' | 'aspect'>) =>
    clips.find((row) => keyOf(row) === keyOf(key)) ?? null;
  const prisma = {
    userAsset: {
      findMany: jest.fn(async ({ where }: { where: { id: { in: number[] } } }) =>
        where.id.in.filter((id) => images.includes(id)).map((id) => ({ id })),
      ),
      findFirst: jest.fn(async ({ where }: { where: { id: number } }) =>
        library.includes(where.id) ? { id: where.id, storedPath: `clips/${where.id}.mp4` } : null,
      ),
    },
    sceneClip: {
      findUnique: jest.fn(async ({ where }: { where: { sourceAssetId_providerId_promptHash_aspect: ClipRow } }) =>
        find(where.sourceAssetId_providerId_promptHash_aspect),
      ),
      upsert: jest.fn(
        async ({ where, create, update }: { where: { sourceAssetId_providerId_promptHash_aspect: ClipRow }; create: Partial<ClipRow>; update: Partial<ClipRow> }) => {
          const existing = find(where.sourceAssetId_providerId_promptHash_aspect);
          if (existing) return Object.assign(existing, update);
          const row = { id: `clip-${clips.length + 1}`, clipAssetId: null, seconds: null, error: null, ...create } as ClipRow;
          clips.push(row);
          return row;
        },
      ),
      update: jest.fn(async ({ where, data }: { where: { id: string }; data: Partial<ClipRow> }) =>
        Object.assign(clips.find((row) => row.id === where.id)!, data),
      ),
    },
  };
  return { prisma, clips };
};

const buildVideos = (providers: string[] = ['grok']) => {
  let next = 100;
  return {
    providers: jest.fn(async () => providers),
    animate: jest.fn(async (_owner: number, input: { sourceAssetId: number; providerId: string }) => ({
      asset: { id: next++ },
      providerId: input.providerId,
      model: 'grok-imagine-video-1.5',
      seconds: 8,
    })),
  };
};

describe('SceneAnimator', () => {
  afterEach(() => {
    delete process.env.VIDEO_AI_MAX_CLIPS;
  });

  it('leaves the scenes alone unless the video asks for AI', async () => {
    const { prisma } = buildPrisma([7]);
    const videos = buildVideos();
    const animator = new SceneAnimator(prisma as never, videos as never);

    for (const animation of [null, { ...ai, mode: 'local' as const }]) {
      const job = jobWith(animation, [7]);
      const result = await animator.animate(job);
      expect(result.scenes).toBe(job.scenes);
      expect(result.animated).toBe(0);
    }
    expect(videos.animate).not.toHaveBeenCalled();
  });

  it('keeps the stills when no video provider is connected', async () => {
    const { prisma } = buildPrisma([7]);
    const videos = buildVideos([]);
    const result = await new SceneAnimator(prisma as never, videos as never).animate(jobWith(ai, [7]));
    expect(result.animated).toBe(0);
    expect(videos.animate).not.toHaveBeenCalled();
  });

  it('swaps each image for its clip and reports progress', async () => {
    const { prisma, clips } = buildPrisma([7, 8]);
    const videos = buildVideos(['grok', 'gemini']);
    const progress: string[] = [];
    const result = await new SceneAnimator(prisma as never, videos as never).animate(
      jobWith({ ...ai, providerId: 'gemini' }, [null, 7, 8, 99]),
      async (done, total) => {
        progress.push(`${done}/${total}`);
      },
    );

    expect(result.animated).toBe(2);
    expect(result.scenes!.map((scene) => scene.backgroundId)).toEqual([null, 100, 101, 99]);
    expect(result.clipSeconds.get(100)).toBe(8);
    expect(progress).toEqual(['0/2', '1/2', '2/2']);
    expect(videos.animate).toHaveBeenCalledWith(1, expect.objectContaining({ providerId: 'gemini', orientation: 'landscape' }));
    expect(clips.every((row) => row.status === 'ready')).toBe(true);
  });

  it('reuses a ready clip that is still in the library', async () => {
    const { prisma } = buildPrisma([7], [100]);
    const videos = buildVideos();
    const animator = new SceneAnimator(prisma as never, videos as never);

    await animator.animate(jobWith(ai, [7]));
    const again = await animator.animate(jobWith(ai, [7]));

    expect(videos.animate).toHaveBeenCalledTimes(1);
    expect(again.scenes![0].backgroundId).toBe(100);
  });

  it('keeps the still of a scene whose clip fails', async () => {
    const { prisma, clips } = buildPrisma([7, 8]);
    const videos = buildVideos();
    videos.animate.mockRejectedValueOnce(new Error('moderation'));
    const result = await new SceneAnimator(prisma as never, videos as never).animate(jobWith(ai, [7, 8]));

    expect(result.animated).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.scenes!.map((scene) => scene.backgroundId)).toContain(7);
    expect(clips.find((row) => row.status === 'failed')?.error).toBe('moderation');
  });

  it('animates at most the configured number of scenes', async () => {
    process.env.VIDEO_AI_MAX_CLIPS = '1';
    const { prisma } = buildPrisma([7, 8]);
    const videos = buildVideos();
    const result = await new SceneAnimator(prisma as never, videos as never).animate(jobWith(ai, [7, 8]));
    expect(videos.animate).toHaveBeenCalledTimes(1);
    expect(result.scenes!.map((scene) => scene.backgroundId)).toEqual([100, 8]);
  });

  it('chains the shots of a long scene on the last frame of the one before', async () => {
    const { prisma } = buildPrisma([7], [100, 101]);
    const videos = buildVideos();
    const lastFrameOf = jest.fn(async () => Buffer.from('png'));
    const animator = new SceneAnimator(prisma as never, videos as never).configure({ lastFrameOf });
    const progress: string[] = [];

    const result = await animator.animate(jobWith(ai, [7], 18), async (done, total) => {
      progress.push(`${done}/${total}`);
    });

    expect(videos.animate).toHaveBeenCalledTimes(2);
    const [first, second] = videos.animate.mock.calls.map(
      (call) => call[1] as unknown as { frame: unknown; seconds: number; prompt: string },
    );
    expect(first.frame).toBeNull();
    expect(second.frame).toEqual({ bytes: Buffer.from('png'), mimeType: 'image/png' });
    expect([first.seconds, second.seconds]).toEqual([9, 9]);
    expect(second.prompt).toContain('last frame of the previous shot');
    expect(lastFrameOf).toHaveBeenCalledWith(expect.stringMatching(/clips\/100\.mp4$/));
    expect(result.scenes![0].backgroundId).toBe(100);
    expect(result.clipChains.get(100)).toEqual([100, 101]);
    expect(progress).toEqual(['0/2', '1/2', '2/2']);

    const again = await animator.animate(jobWith(ai, [7], 18));
    expect(videos.animate).toHaveBeenCalledTimes(2);
    expect(again.clipChains.get(100)).toEqual([100, 101]);
  });

  it('stops a chain at the shot that fails and keeps what it has', async () => {
    const { prisma } = buildPrisma([7], [100]);
    const videos = buildVideos();
    videos.animate
      .mockImplementationOnce(async () => ({ asset: { id: 100 }, providerId: 'grok', model: 'm', seconds: 9 }))
      .mockRejectedValueOnce(new Error('moderation'));
    const animator = new SceneAnimator(prisma as never, videos as never).configure({
      lastFrameOf: async () => Buffer.from('png'),
    });

    const result = await animator.animate(jobWith(ai, [7], 25));

    expect(videos.animate).toHaveBeenCalledTimes(2);
    expect(result.failed).toBe(1);
    expect(result.animated).toBe(1);
    expect(result.clipChains.get(100)).toEqual([100]);
  });

  it('ties the first shot of a scene to the scene before it', async () => {
    const { prisma } = buildPrisma([7, 8]);
    const videos = buildVideos();
    await new SceneAnimator(prisma as never, videos as never).animate(jobWith(ai, [7, 8]));
    const prompts = videos.animate.mock.calls.map((call) => (call[1] as unknown as { prompt: string }).prompt);
    expect(prompts.some((prompt) => prompt.includes('It follows a shot of Escena 0'))).toBe(true);
  });
});

describe('scene animator helpers', () => {
  it('reads the frame shape', () => {
    expect(orientationOfFrame({ width: 1280, height: 720 })).toBe('landscape');
    expect(orientationOfFrame({ width: 720, height: 1280 })).toBe('portrait');
    expect(orientationOfFrame({ width: 1080, height: 1080 })).toBe('square');
  });

  it('changes the cache key with the length and the clip a shot continues', () => {
    expect(clipPromptHash('a', 8)).not.toBe(clipPromptHash('a', 6));
    expect(clipPromptHash('a', 8)).toBe(clipPromptHash('a', 8));
    expect(clipPromptHash('a', 8, 100)).not.toBe(clipPromptHash('a', 8));
    expect(clipPromptHash('a', 8, 100)).not.toBe(clipPromptHash('a', 8, 101));
  });
});
