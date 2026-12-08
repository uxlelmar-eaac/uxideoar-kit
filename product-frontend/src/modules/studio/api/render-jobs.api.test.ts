import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
const get = vi.fn();

vi.mock('@/common/api/HttpClient', () => ({
  httpClient: {
    post: (...args: unknown[]) => post(...args),
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock('@/common/config/environment', () => ({
  config: { BACKEND_URL: 'http://api.test:4005' },
}));

import {
  DEFAULT_TEMPLATE_ID,
  createRenderJob,
  getRenderJob,
  getRenderTemplates,
  isRenderJobClosed,
  listRenderJobs,
  renderArtifactUrl,
} from './render-jobs.api';

const job = {
  id: 'job-1',
  status: 'QUEUED' as const,
  source: { templateId: DEFAULT_TEMPLATE_ID, scriptText: 'A script.', voiceEnabled: false },
  artifacts: [],
  failureReason: null,
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

describe('render-jobs.api', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
  });

  it('creates the job against the backend route', async () => {
    post.mockResolvedValue(job);

    await createRenderJob({ templateId: DEFAULT_TEMPLATE_ID, scriptText: 'A script.' });

    expect(post).toHaveBeenCalledWith('/render-jobs', {
      templateId: DEFAULT_TEMPLATE_ID,
      scriptText: 'A script.',
    });
  });

  it('reads one job by id', async () => {
    get.mockResolvedValue(job);

    await expect(getRenderJob('job-1')).resolves.toEqual(job);
    expect(get).toHaveBeenCalledWith('/render-jobs/job-1');
  });

  it('builds the artifact url the browser will play', () => {
    expect(renderArtifactUrl('job-1', 'VIDEO')).toBe(
      '/backend/render-jobs/job-1/artifacts/VIDEO',
    );
    expect(renderArtifactUrl('job-1', 'SUBTITLES')).toBe(
      '/backend/render-jobs/job-1/artifacts/SUBTITLES',
    );
  });

  it('stops polling only for final statuses', () => {
    expect(isRenderJobClosed('QUEUED')).toBe(false);
    expect(isRenderJobClosed('RUNNING')).toBe(false);
    expect(isRenderJobClosed('SUCCEEDED')).toBe(true);
    expect(isRenderJobClosed('FAILED')).toBe(true);
    expect(isRenderJobClosed('CANCELLED')).toBe(true);
  });

  it('reads the template catalog from the backend', async () => {
    get.mockResolvedValue([]);

    await getRenderTemplates();

    expect(get).toHaveBeenCalledWith('/render-jobs/templates');
  });

  it('asks for a page of the catalog without query noise', async () => {
    get.mockResolvedValue({ jobs: [], nextCursor: null });

    await listRenderJobs();
    expect(get).toHaveBeenLastCalledWith('/render-jobs');

    await listRenderJobs({ limit: 12 });
    expect(get).toHaveBeenLastCalledWith('/render-jobs?limit=12');

    await listRenderJobs({ limit: 12, cursor: 'cursor-1' });
    expect(get).toHaveBeenLastCalledWith('/render-jobs?limit=12&cursor=cursor-1');
  });
});
