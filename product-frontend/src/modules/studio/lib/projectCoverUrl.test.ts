import { describe, expect, it } from 'vitest';
import type { StagesProgress } from '../api/styles.api';
import { projectCoverUrl } from './projectCoverUrl';

describe('projectCoverUrl', () => {
  it('prefers the project cover stage job thumbnail', () => {
    const progress: StagesProgress = {
      stages: [
        {
          name: 'Cover',
          readyKey: 'cover.png',
          phase: 'delivery',
          done: true,
          status: 'done',
          job: {
            id: 'cover-job',
            status: 'SUCCEEDED',
            progress: 100,
            stage: 'done',
          },
        },
      ],
      current: -1,
      finished: true,
      activeWait: null,
      hasActiveJob: false,
    };
    expect(projectCoverUrl(progress, 'fallback-job')).toBe(
      '/backend/render-jobs/cover-job/artifacts/THUMBNAIL',
    );
  });

  it('falls back to the watched job when cover is missing', () => {
    expect(projectCoverUrl(null, 'job-1')).toBe(
      '/backend/render-jobs/job-1/artifacts/THUMBNAIL',
    );
  });
});
