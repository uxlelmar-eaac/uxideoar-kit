import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getProjectArtifactOrNull } from './studio-projects.api';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/common/api/HttpClient', () => ({ httpClient: http }));

describe('getProjectArtifactOrNull', () => {
  beforeEach(() => http.get.mockReset());

  it('probes with optional=1 so a missing stage is not a 404', async () => {
    http.get.mockResolvedValue({ readyKey: 'research.md', textContent: null });
    await expect(getProjectArtifactOrNull('p1', 'research.md')).resolves.toBeNull();
    expect(http.get).toHaveBeenCalledWith(
      '/studio/projects/p1/artifacts/research.md?optional=1',
    );
  });

  it('returns the artifact when it exists', async () => {
    http.get.mockResolvedValue({ readyKey: 'out/final.mp4', textContent: 'job-1' });
    await expect(getProjectArtifactOrNull('p1', 'out/final.mp4')).resolves.toEqual({
      readyKey: 'out/final.mp4',
      textContent: 'job-1',
    });
  });
});
