import { findSidecarTokenIssues } from './sidecar-env.rules';

const strongToken = 'a'.repeat(32);

describe('findSidecarTokenIssues', () => {
  it('ignores development even when a token is missing', () => {
    expect(
      findSidecarTokenIssues({ NODE_ENV: 'development', GPU_WORKER_URL: 'http://gpu:4300' }),
    ).toEqual([]);
  });

  it('ignores a sidecar that has no URL', () => {
    expect(findSidecarTokenIssues({ NODE_ENV: 'production' })).toEqual([]);
  });

  it('flags a production URL without a token, with a short one or with the placeholder', () => {
    const issues = findSidecarTokenIssues({
      NODE_ENV: 'production',
      MOTION_RENDERER_URL: 'http://motion:4100',
      MANIM_RENDERER_URL: 'http://manim:4200',
      MANIM_RENDERER_TOKEN: 'short',
      GPU_WORKER_URL: 'http://gpu:4300',
      GPU_WORKER_TOKEN: '<GPU_TOKEN>',
      MATTE_URL: 'http://matte:4410',
    });
    expect(issues.map((issue) => issue.variable)).toEqual([
      'MOTION_RENDERER_TOKEN',
      'MANIM_RENDERER_TOKEN',
      'GPU_WORKER_TOKEN',
      'MATTE_TOKEN',
    ]);
  });

  it('accepts a production URL with a strong token', () => {
    expect(
      findSidecarTokenIssues({
        NODE_ENV: 'production',
        GPU_WORKER_URL: 'http://gpu:4300',
        GPU_WORKER_TOKEN: strongToken,
      }),
    ).toEqual([]);
  });
});
