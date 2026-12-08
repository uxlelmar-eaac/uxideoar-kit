import { BadRequestException, HttpStatus } from '@nestjs/common';
import {
  DEFAULT_MAX_OPEN_JOBS_PER_USER,
  assertWithinRenderQuota,
  estimateNarrationSeconds,
  renderLimits,
} from './render-quota';

const withEnv = (
  vars: Record<string, string | undefined>,
  run: () => void,
): void => {
  const previous = Object.fromEntries(
    Object.keys(vars).map(key => [key, process.env[key]]),
  );
  for (const [key, value] of Object.entries(vars)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

describe('render quota', () => {
  it('estimates narration from the word count', () => {
    expect(estimateNarrationSeconds('uno dos tres cuatro cinco')).toBe(2);
    expect(estimateNarrationSeconds('   ')).toBe(0);
  });

  it('uses defaults when nothing is configured', () => {
    withEnv(
      {
        RENDER_MAX_OPEN_JOBS_PER_USER: undefined,
        RENDER_MAX_VIDEO_SECONDS: 'abc',
      },
      () => {
        expect(renderLimits()).toEqual({
          maxOpenJobs: DEFAULT_MAX_OPEN_JOBS_PER_USER,
          maxVideoSeconds: 600,
        });
      },
    );
  });

  it('answers 429 when the person already has the maximum in progress', () => {
    withEnv({ RENDER_MAX_OPEN_JOBS_PER_USER: '2' }, () => {
      expect(() =>
        assertWithinRenderQuota({ openJobs: 1, scriptText: 'hola' }),
      ).not.toThrow();
      try {
        assertWithinRenderQuota({ openJobs: 2, scriptText: 'hola' });
        throw new Error('expected a quota error');
      } catch (error) {
        const response = error as {
          getStatus(): number;
          getResponse(): unknown;
        };
        expect(response.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
        expect(response.getResponse()).toMatchObject({
          code: 'RENDER_QUEUE_FULL',
        });
      }
    });
  });

  it('refuses scripts whose narration would run past the limit', () => {
    withEnv({ RENDER_MAX_VIDEO_SECONDS: '4' }, () => {
      const long = Array.from({ length: 20 }, () => 'palabra').join(' ');
      let caught: unknown;
      try {
        assertWithinRenderQuota({ openJobs: 0, scriptText: long });
      } catch (error) {
        caught = error;
      }
      expect(caught).toBeInstanceOf(BadRequestException);
      expect((caught as BadRequestException).getResponse()).toMatchObject({
        code: 'RENDER_VIDEO_TOO_LONG',
      });
    });
  });

  it('treats zero as no limit', () => {
    withEnv(
      { RENDER_MAX_OPEN_JOBS_PER_USER: '0', RENDER_MAX_VIDEO_SECONDS: '0' },
      () => {
        const long = Array.from({ length: 5000 }, () => 'palabra').join(' ');
        expect(() =>
          assertWithinRenderQuota({ openJobs: 99, scriptText: long }),
        ).not.toThrow();
      },
    );
  });
});
