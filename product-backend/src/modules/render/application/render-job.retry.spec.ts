import { ConflictException, NotFoundException } from '@nestjs/common';
import { RENDER_JOB_STATUS } from '../domain/render-job.type';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobService, type RenderActor } from './render-job.service';

const owner: RenderActor = { id: 7, role: 'CLIENT' };
const root: RenderActor = { id: 1, role: 'ROOT' };

const failed = {
  id: 'job-1',
  organizationId: null,
  ownerId: 7,
  status: RENDER_JOB_STATUS.FAILED,
  source: {
    templateId: 'explainer-vertical',
    scriptText: 'A script.',
    voiceEnabled: true,
    voiceId: 'es-MX-DaliaNeural',
    musicAssetId: 3,
    lookId: 'barra',
  },
  styleId: 'noticias',
  studioProjectId: 'project-1',
  scenes: [{ index: 0, text: 'A script.', backgroundId: 5 }],
  artifacts: [],
  failureReason: 'ffmpeg exited with code 1',
  progress: 40,
  stage: 'frames',
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

describe('RenderJobService.retry', () => {
  let repository: RenderJobRepository;
  let service: RenderJobService;

  beforeEach(() => {
    repository = {
      create: jest.fn(async (created) => created),
      countOpen: jest.fn(async () => 0),
      findById: jest.fn(),
    } as unknown as RenderJobRepository;
    service = new RenderJobService(repository, { abort: jest.fn() } as never);
  });

  it('queues a new job with the same source, scenes, style and project', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(failed);

    const retried = await service.retry('job-1', owner);

    expect(retried.id).not.toBe('job-1');
    expect(retried.status).toBe(RENDER_JOB_STATUS.QUEUED);
    expect(retried.failureReason).toBeNull();
    expect(retried.progress).toBe(0);
    expect(retried.source).toEqual(failed.source);
    expect(retried.scenes).toEqual(failed.scenes);
    expect(retried.styleId).toBe('noticias');
    expect(retried.studioProjectId).toBe('project-1');
    expect((repository.create as jest.Mock).mock.calls[0][1]).toBe(7);
  });

  it('keeps the original owner when ROOT retries someone else\'s job', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(failed);

    await service.retry('job-1', root);

    expect(repository.findById).toHaveBeenCalledWith('job-1', undefined);
    expect((repository.create as jest.Mock).mock.calls[0][1]).toBe(7);
  });

  it('also retries a cancelled job', async () => {
    (repository.findById as jest.Mock).mockResolvedValue({
      ...failed,
      status: RENDER_JOB_STATUS.CANCELLED,
    });

    await expect(service.retry('job-1', owner)).resolves.toMatchObject({
      status: RENDER_JOB_STATUS.QUEUED,
    });
  });

  it('refuses a job that is still open or already succeeded', async () => {
    for (const status of [
      RENDER_JOB_STATUS.QUEUED,
      RENDER_JOB_STATUS.RUNNING,
      RENDER_JOB_STATUS.SUCCEEDED,
    ]) {
      (repository.findById as jest.Mock).mockResolvedValue({ ...failed, status });
      await expect(service.retry('job-1', owner)).rejects.toBeInstanceOf(ConflictException);
    }
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('answers 404 for a job the actor cannot see', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(null);

    await expect(service.retry('job-1', owner)).rejects.toBeInstanceOf(NotFoundException);
  });
});
