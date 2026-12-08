import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RENDER_JOB_STATUS } from '../domain/render-job.type';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobService, type RenderActor } from './render-job.service';

const owner: RenderActor = { id: 7, role: 'CLIENT' };
const SRT = '1\n00:00:00,000 --> 00:00:02,000\nJUEGA YA gratis.\n';

const succeeded = {
  id: 'job-1',
  organizationId: null,
  ownerId: 7,
  status: RENDER_JOB_STATUS.SUCCEEDED,
  source: {
    templateId: 'vertical-reel',
    scriptText: 'Juega gratis.',
    voiceEnabled: true,
    voiceId: 'es-MX-JorgeNeural',
    musicAssetId: null,
  },
  styleId: 'reel',
  studioProjectId: 'project-1',
  scenes: [{ index: 0, text: 'Juega gratis.', backgroundId: null }],
  artifacts: [
    {
      kind: 'VIDEO',
      relativePath: 'video.mp4',
      byteSize: 1,
      checksumSha256: 'x',
    },
    {
      kind: 'SUBTITLES',
      relativePath: 'subtitles.srt',
      byteSize: 1,
      checksumSha256: 'x',
    },
  ],
  failureReason: null,
  progress: 100,
  stage: 'done',
  createdAt: '2026-11-19T00:00:00.000Z',
  updatedAt: '2026-11-19T00:00:00.000Z',
};

describe('RenderJobService.reburnSubtitles', () => {
  const previous = process.env.RENDER_WORKSPACE_DIR;
  let repository: RenderJobRepository;
  let moveStudioDelivery: jest.Mock;
  let service: RenderJobService;

  beforeEach(() => {
    const root = mkdtempSync(join(tmpdir(), 'reburn-'));
    mkdirSync(join(root, 'job-1'));
    writeFileSync(join(root, 'job-1', 'subtitles.srt'), SRT);
    writeFileSync(join(root, 'job-1', 'video.mp4'), 'video');
    process.env.RENDER_WORKSPACE_DIR = root;
    moveStudioDelivery = jest.fn(() => Promise.resolve());
    repository = {
      create: jest.fn((created: unknown) => Promise.resolve(created)),
      countOpen: jest.fn(() => Promise.resolve(0)),
      findById: jest.fn(() => Promise.resolve(succeeded)),
      moveStudioDelivery,
    } as unknown as RenderJobRepository;
    service = new RenderJobService(repository, { abort: jest.fn() } as never);
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.RENDER_WORKSPACE_DIR;
    else process.env.RENDER_WORKSPACE_DIR = previous;
  });

  it('re-renders an older job (no clean base) once with the edited cues instead of stacking them', async () => {
    const job = await service.reburnSubtitles('job-1', owner);

    expect(job.id).not.toBe('job-1');
    expect(job.status).toBe(RENDER_JOB_STATUS.QUEUED);
    expect(job.studioProjectId).toBe('project-1');
    expect(job.source.voiceId).toBe('es-MX-JorgeNeural');
    expect(job.source.captions?.map(word => word.text)).toEqual([
      'JUEGA',
      'YA',
      'gratis.',
    ]);
    expect(job.source.captions?.at(-1)).toMatchObject({
      endMs: 2000,
      cueEnd: true,
    });
    expect(moveStudioDelivery).toHaveBeenCalledWith('job-1', job.id);
  });

  it('serves an edited SRT with its size on disk', async () => {
    const edited =
      '1\n00:00:00,000 --> 00:00:02,000\nJuega gratis en uxcupar.com';
    await service.patchSubtitles('job-1', edited, owner);

    const artifact = await service.findArtifact('job-1', 'SUBTITLES', owner);

    expect(artifact.byteSize).toBe(Buffer.byteLength(`${edited}\n`));
  });
});
