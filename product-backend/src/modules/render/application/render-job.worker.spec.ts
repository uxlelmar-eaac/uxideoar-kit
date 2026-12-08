import { RENDER_ARTIFACT_KIND, RENDER_JOB_STATUS, type RenderJob } from '../domain/render-job.type';
import type { RenderEngine } from '../infrastructure/ffmpeg-render-engine';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobWorker } from './render-job.worker';

const claimedJob: RenderJob = {
  id: 'job-1',
  organizationId: null,
  scenes: null,
  ownerId: 1,
  status: RENDER_JOB_STATUS.RUNNING,
  source: { templateId: 'explainer-horizontal', scriptText: 'A script.', voiceEnabled: false, musicAssetId: null },
  styleId: null,
  studioProjectId: 'proj-1',
  artifacts: [],
  failureReason: null,
  progress: 0,
  stage: 'queued',
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

const videoArtifact = {
  kind: RENDER_ARTIFACT_KIND.VIDEO,
  relativePath: 'video.mp4',
  byteSize: 1024,
  checksumSha256: 'c'.repeat(64),
};

const buildRepository = () =>
  ({
    claimNextQueued: jest.fn(),
    findById: jest.fn().mockResolvedValue(claimedJob),
    markSucceeded: jest.fn(),
    markFailed: jest.fn(),
    promoteStudioArtifacts: jest.fn(),
    reportProgress: jest.fn(),
  }) as unknown as RenderJobRepository;

const buildEngine = (): RenderEngine => ({ render: jest.fn() }) as unknown as RenderEngine;

describe('RenderJobWorker', () => {
  let repository: ReturnType<typeof buildRepository>;
  let engine: ReturnType<typeof buildEngine>;
  let worker: RenderJobWorker;

  beforeEach(() => {
    repository = buildRepository();
    engine = buildEngine();
    worker = new RenderJobWorker(repository, engine, {
        forOwner: async () => ({ pathFor: () => null }),
        musicPathFor: async () => null,
      } as never);
  });

  it('does nothing when the queue is empty', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(null);

    await worker.tick();

    expect(engine.render).not.toHaveBeenCalled();
    expect(repository.markSucceeded).not.toHaveBeenCalled();
    expect(repository.markFailed).not.toHaveBeenCalled();
  });

  it('renders a claimed job and marks it succeeded with its artifacts', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (engine.render as jest.Mock).mockResolvedValue([videoArtifact]);
    (repository.markSucceeded as jest.Mock).mockResolvedValue(true);

    await worker.tick();

    expect(engine.render).toHaveBeenCalledWith(claimedJob, expect.any(Function), { pathFor: expect.any(Function), clipSecondsFor: expect.any(Function), clipChainFor: expect.any(Function), clipTraitsFor: expect.any(Function) }, null, null);
    expect(repository.markSucceeded).toHaveBeenCalledWith('job-1', [videoArtifact]);
    expect(repository.promoteStudioArtifacts).toHaveBeenCalledWith(claimedJob, [videoArtifact]);
  });

  it('passes the uploaded narration file and null when there is none', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue({
      ...claimedJob,
      source: { ...claimedJob.source, narrationAssetId: 9 },
    });
    (engine.render as jest.Mock).mockResolvedValue([videoArtifact]);
    (repository.markSucceeded as jest.Mock).mockResolvedValue(true);
    worker = new RenderJobWorker(repository, engine, {
      forOwner: async () => ({ pathFor: () => null }),
      musicPathFor: async (_owner: number | null, assetId: number | null) =>
        assetId === 9 ? '/var/own.wav' : null,
    } as never);

    await worker.tick();

    expect(engine.render).toHaveBeenCalledWith(
      expect.objectContaining({ source: expect.objectContaining({ narrationAssetId: 9 }) }),
      expect.any(Function),
      {
        pathFor: expect.any(Function),
        clipSecondsFor: expect.any(Function),
        clipChainFor: expect.any(Function),
        clipTraitsFor: expect.any(Function),
      },
      null,
      '/var/own.wav',
    );
  });

  it('animates the scenes first and renders with their clips', async () => {
    const clipScenes = [{ index: 0, text: 'Uno', backgroundId: 42 }];
    const animator = {
      needsNarrationFirst: () => false,
      animate: jest.fn(async (_job: RenderJob, onProgress: (done: number, total: number) => Promise<void>) => {
        await onProgress(1, 2);
        await onProgress(2, 2);
        return { scenes: clipScenes, clipSeconds: new Map([[42, 8]]), animated: 2, failed: 0 };
      }),
    };
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (engine.render as jest.Mock).mockResolvedValue([videoArtifact]);
    (repository.markSucceeded as jest.Mock).mockResolvedValue(true);
    worker = new RenderJobWorker(
      repository,
      engine,
      { forOwner: async () => ({ pathFor: () => '/clip.mp4' }), musicPathFor: async () => null } as never,
      animator as never,
    );

    await worker.tick();

    expect(repository.reportProgress).toHaveBeenCalledWith('job-1', 'animating:1/2', 5);
    expect(repository.reportProgress).toHaveBeenCalledWith('job-1', 'animating:2/2', 9);
    const [rendered, , lookup] = (engine.render as jest.Mock).mock.calls[0];
    expect(rendered.scenes).toBe(clipScenes);
    expect(lookup.clipSecondsFor(42)).toBe(8);
    expect(lookup.clipSecondsFor(7)).toBeNull();
  });

  it('narrates first for engine scenes and renders with that same narration', async () => {
    const prepared = { wavPath: '/work/job-1/narration.wav', durationSeconds: 9 };
    const animator = {
      needsNarrationFirst: () => true,
      animate: jest.fn(async () => ({
        scenes: null,
        clipSeconds: new Map(),
        clipChains: new Map(),
        clipTraits: new Map([[42, { isDesigned: true, framesPerSecond: 30 }]]),
        animated: 1,
        failed: 0,
      })),
    };
    const prepass = { prepare: jest.fn(async () => prepared) };
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (engine.render as jest.Mock).mockResolvedValue([videoArtifact]);
    (repository.markSucceeded as jest.Mock).mockResolvedValue(true);
    worker = new RenderJobWorker(
      repository,
      engine,
      { forOwner: async () => ({ pathFor: () => '/clip.mp4' }), musicPathFor: async () => null } as never,
      animator as never,
      prepass as never,
    );

    await worker.tick();

    expect(prepass.prepare).toHaveBeenCalledTimes(1);
    expect(animator.animate).toHaveBeenCalledWith(claimedJob, expect.any(Function), prepared);
    const [, , lookup, , narrationPath] = (engine.render as jest.Mock).mock.calls[0];
    expect(narrationPath).toBe(prepared.wavPath);
    expect(lookup.clipTraitsFor(42)).toEqual({ isDesigned: true, framesPerSecond: 30 });
  });

  it('marks the job failed with the engine reason when rendering throws', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (engine.render as jest.Mock).mockRejectedValue(new Error('ffmpeg exited with code 1'));
    (repository.markFailed as jest.Mock).mockResolvedValue(true);

    await worker.tick();

    expect(repository.markFailed).toHaveBeenCalledWith('job-1', 'ffmpeg exited with code 1');
    expect(repository.markSucceeded).not.toHaveBeenCalled();
  });

  it('fails the job when the engine returns no video, without retrying forever', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (engine.render as jest.Mock).mockResolvedValue([]);
    (repository.markFailed as jest.Mock).mockResolvedValue(true);

    await worker.tick();

    expect(repository.markFailed).toHaveBeenCalledWith('job-1', expect.stringContaining('VIDEO'));
  });

  it('does not claim a second job while one is being rendered', async () => {
    let release: (value: RenderJob) => void = () => undefined;
    (repository.claimNextQueued as jest.Mock).mockImplementation(
      () => new Promise<RenderJob>((resolve) => (release = resolve)),
    );
    (engine.render as jest.Mock).mockResolvedValue([videoArtifact]);
    (repository.markSucceeded as jest.Mock).mockResolvedValue(true);

    const first = worker.tick();
    await worker.tick();
    release(claimedJob);
    await first;

    expect(repository.claimNextQueued).toHaveBeenCalledTimes(1);
  });

  it('survives a repository error while polling', async () => {
    (repository.claimNextQueued as jest.Mock).mockRejectedValue(new Error('connection lost'));

    await expect(worker.tick()).resolves.toBeUndefined();
  });

  it('stops without failing when the job was cancelled mid-render', async () => {
    (repository.claimNextQueued as jest.Mock).mockResolvedValue(claimedJob);
    (repository.findById as jest.Mock)
      .mockResolvedValueOnce(claimedJob)
      .mockResolvedValueOnce({ ...claimedJob, status: RENDER_JOB_STATUS.CANCELLED });
    (engine.render as jest.Mock).mockImplementation(async (_job, onProgress) => {
      await onProgress('frames', 40);
      return [videoArtifact];
    });

    await worker.tick();

    expect(repository.markSucceeded).not.toHaveBeenCalled();
    expect(repository.markFailed).not.toHaveBeenCalled();
  });
});
