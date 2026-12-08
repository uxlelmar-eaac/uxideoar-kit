import { NotFoundException } from '@nestjs/common';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  RENDER_ARTIFACT_KIND,
  RENDER_JOB_STATUS,
} from '../domain/render-job.type';
import { RenderJobRepository } from '../infrastructure/render-job.repository';
import { RenderJobService, type RenderActor } from './render-job.service';

const owner: RenderActor = { id: 7, role: 'CLIENT' };

const job = {
  id: 'job-1',
  organizationId: null,
  scenes: null,
  ownerId: 7,
  status: RENDER_JOB_STATUS.SUCCEEDED,
  source: {
    templateId: 'explainer-horizontal',
    scriptText: 'A script.',
    voiceEnabled: false,
  },
  artifacts: [],
  failureReason: null,
  progress: 100,
  stage: 'done',
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

let repository: RenderJobRepository;
let service: RenderJobService;

beforeEach(() => {
  repository = { findById: jest.fn() } as unknown as RenderJobRepository;
  service = new RenderJobService(repository, { abort: jest.fn() } as never);
});

describe('RenderJobService.findArtifact', () => {
  const jobWithVideo = {
    ...job,
    artifacts: [
      {
        kind: RENDER_ARTIFACT_KIND.VIDEO,
        relativePath: 'video.mp4',
        byteSize: 2048,
        checksumSha256: 'a'.repeat(64),
      },
    ],
  };

  let workspace: string;
  const previousWorkspace = process.env.RENDER_WORKSPACE_DIR;

  beforeEach(() => {
    workspace = mkdtempSync(join(tmpdir(), 'render-artifacts-'));
    mkdirSync(join(workspace, 'job-1'));
    writeFileSync(join(workspace, 'job-1', 'video.mp4'), 'video');
    process.env.RENDER_WORKSPACE_DIR = workspace;
  });

  afterEach(() => {
    rmSync(workspace, { recursive: true, force: true });
    if (previousWorkspace === undefined)
      delete process.env.RENDER_WORKSPACE_DIR;
    else process.env.RENDER_WORKSPACE_DIR = previousWorkspace;
  });

  it('404s with an explicit code once retention removed the file', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(jobWithVideo);
    rmSync(join(workspace, 'job-1', 'video.mp4'));

    await expect(
      service.findArtifact('job-1', RENDER_ARTIFACT_KIND.VIDEO, owner),
    ).rejects.toMatchObject({ response: { code: 'RENDER_ARTIFACT_EXPIRED' } });
  });

  it('resolves a stored artifact to a deliverable file', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(jobWithVideo);

    const deliverable = await service.findArtifact(
      'job-1',
      RENDER_ARTIFACT_KIND.VIDEO,
      owner,
    );

    expect(deliverable.absolutePath.endsWith('/job-1/video.mp4')).toBe(true);
    expect(deliverable.contentType).toBe('video/mp4');
    expect(deliverable.fileName).toBe('video.mp4');
    // Served with the size on disk ('video'), not the stored 2048.
    expect(deliverable.byteSize).toBe(5);
  });

  it('404s when the job has no artifact of that kind', async () => {
    (repository.findById as jest.Mock).mockResolvedValue(jobWithVideo);
    await expect(
      service.findArtifact('job-1', RENDER_ARTIFACT_KIND.THUMBNAIL, owner),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('404s instead of reading outside the workspace when a path is tampered with', async () => {
    (repository.findById as jest.Mock).mockResolvedValue({
      ...job,
      artifacts: [
        {
          kind: RENDER_ARTIFACT_KIND.VIDEO,
          relativePath: '../../../../etc/passwd',
          byteSize: 12,
          checksumSha256: 'b'.repeat(64),
        },
      ],
    });

    await expect(
      service.findArtifact('job-1', RENDER_ARTIFACT_KIND.VIDEO, owner),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
