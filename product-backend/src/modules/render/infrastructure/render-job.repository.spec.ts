import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { RENDER_ARTIFACT_KIND, RENDER_JOB_STATUS, renderLookOrDefault, type RenderJob } from '../domain/render-job.type';
import { RenderJobRepository } from './render-job.repository';

type PrismaDouble = {
  renderJob: { create: jest.Mock; findFirst: jest.Mock; updateMany: jest.Mock };
  renderArtifact: { createMany: jest.Mock };
  $transaction: jest.Mock;
};

const buildPrismaDouble = (): PrismaDouble => {
  const double: PrismaDouble = {
    renderJob: { create: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn() },
    renderArtifact: { createMany: jest.fn() },
    $transaction: jest.fn(),
  };
  double.$transaction.mockImplementation(async (callback: (tx: PrismaDouble) => unknown) => callback(double));
  return double;
};

const queuedJob: RenderJob = {
  id: 'job-1',
  organizationId: null,
  scenes: null,
  ownerId: 1,
  status: RENDER_JOB_STATUS.QUEUED,
  source: { templateId: 'explainer-horizontal', scriptText: 'A script.', voiceEnabled: false, musicAssetId: null },
  artifacts: [],
  failureReason: null,
  progress: 0,
  stage: 'queued',
  styleId: null,
  studioProjectId: null,
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

const jobRow = {
  id: 'job-1',
  organizationId: null,
  ownerId: 1,
  progress: 0,
  stage: 'queued',
  status: RENDER_JOB_STATUS.QUEUED,
  templateId: 'explainer-horizontal',
  scriptText: 'A script.',
  voiceEnabled: false,
  musicAssetId: null,
  failureReason: null,
  createdAt: new Date('2026-11-03T00:00:00.000Z'),
  updatedAt: new Date('2026-11-03T00:00:00.000Z'),
  artifacts: [
    {
      id: 'artifact-1',
      renderJobId: 'job-1',
      kind: RENDER_ARTIFACT_KIND.VIDEO,
      relativePath: 'out/video.mp4',
      byteSize: 2048,
      checksumSha256: 'b'.repeat(64),
      createdAt: new Date('2026-11-03T00:00:00.000Z'),
    },
  ],
};

describe('RenderJobRepository', () => {
  let prisma: PrismaDouble;
  let repository: RenderJobRepository;

  beforeEach(() => {
    prisma = buildPrismaDouble();
    repository = new RenderJobRepository(prisma as unknown as PrismaService);
  });

  describe('create', () => {
    it('flattens the domain source into columns and returns the domain shape', async () => {
      prisma.renderJob.create.mockResolvedValue({ ...jobRow, artifacts: [] });

      const created = await repository.create(queuedJob, 1);

      expect(prisma.renderJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            id: 'job-1',
            status: RENDER_JOB_STATUS.QUEUED,
            templateId: 'explainer-horizontal',
            scriptText: 'A script.',
            voiceEnabled: false,
            musicAssetId: null,
          }),
          include: { artifacts: true },
        }),
      );
      expect(created).toEqual({ ...queuedJob, artifacts: [] });
    });

    it('stores an uploaded narration id and reads it back', async () => {
      prisma.renderJob.create.mockResolvedValue({
        ...jobRow,
        narrationAssetId: 9,
        artifacts: [],
      });

      const created = await repository.create(
        { ...queuedJob, source: { ...queuedJob.source, narrationAssetId: 9 } },
        1,
      );

      expect(prisma.renderJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ narrationAssetId: 9 }),
        }),
      );
      expect(created.source.narrationAssetId).toBe(9);
    });

    it('stores a catalog look and reads it back', async () => {
      prisma.renderJob.create.mockResolvedValue({ ...jobRow, lookId: 'barra', artifacts: [] });

      const created = await repository.create(
        { ...queuedJob, source: { ...queuedJob.source, lookId: 'barra' } },
        1,
      );

      expect(prisma.renderJob.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ lookId: 'barra' }),
        }),
      );
      expect(created.source.lookId).toBe('barra');
    });

    it('does not keep an unknown look id', () => {
      expect(renderLookOrDefault('not-a-look')).toBe('plano');
      expect(renderLookOrDefault(null)).toBe('plano');
    });

    it('persists artifacts created with the job', async () => {
      prisma.renderJob.create.mockResolvedValue(jobRow);

      const created = await repository.create(queuedJob, 1);

      expect(created.artifacts).toEqual([
        {
          kind: RENDER_ARTIFACT_KIND.VIDEO,
          relativePath: 'out/video.mp4',
          byteSize: 2048,
          checksumSha256: 'b'.repeat(64),
        },
      ]);
    });
  });

  describe('findById', () => {
    it('returns null when the job does not exist', async () => {
      prisma.renderJob.findFirst.mockResolvedValue(null);
      await expect(repository.findById('missing')).resolves.toBeNull();
    });

    it('maps dates to ISO strings and keeps the artifact list', async () => {
      prisma.renderJob.findFirst.mockResolvedValue(jobRow);

      const found = await repository.findById('job-1');

      expect(found?.createdAt).toBe('2026-11-03T00:00:00.000Z');
      expect(found?.source.templateId).toBe('explainer-horizontal');
      expect(found?.artifacts).toHaveLength(1);
    });
  });

  describe('compare-and-set transitions', () => {
    it('marks running only from queued', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 1 });

      await expect(repository.markRunning('job-1')).resolves.toBe(true);
      expect(prisma.renderJob.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-1', status: { in: [RENDER_JOB_STATUS.QUEUED] } },
          data: expect.objectContaining({ status: RENDER_JOB_STATUS.RUNNING }),
        }),
      );
    });

    it('reports false when another process already moved the job', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 0 });
      await expect(repository.markRunning('job-1')).resolves.toBe(false);
    });

    it('stores the reason when a running job fails', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 1 });

      await repository.markFailed('job-1', 'ffmpeg exited with code 1');

      expect(prisma.renderJob.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'job-1', status: { in: [RENDER_JOB_STATUS.RUNNING] } },
          data: expect.objectContaining({
            status: RENDER_JOB_STATUS.FAILED,
            failureReason: 'ffmpeg exited with code 1',
          }),
        }),
      );
    });

    it('cancels from queued or running', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 1 });

      await repository.markCancelled('job-1');

      expect(prisma.renderJob.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'job-1',
            status: { in: [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.RUNNING] },
          },
        }),
      );
    });
  });

  describe('markSucceeded', () => {
    const artifacts = [
      {
        kind: RENDER_ARTIFACT_KIND.VIDEO,
        relativePath: 'out/video.mp4',
        byteSize: 2048,
        checksumSha256: 'b'.repeat(64),
      },
    ];

    it('writes the artifacts in the same transaction as the status', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 1 });
      prisma.renderArtifact.createMany.mockResolvedValue({ count: 1 });

      await expect(repository.markSucceeded('job-1', artifacts)).resolves.toBe(true);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.renderArtifact.createMany).toHaveBeenCalledWith({
        data: [{ renderJobId: 'job-1', ...artifacts[0] }],
      });
    });

    it('does not write artifacts when the job was not running', async () => {
      prisma.renderJob.updateMany.mockResolvedValue({ count: 0 });

      await expect(repository.markSucceeded('job-1', artifacts)).resolves.toBe(false);
      expect(prisma.renderArtifact.createMany).not.toHaveBeenCalled();
    });
  });
});
