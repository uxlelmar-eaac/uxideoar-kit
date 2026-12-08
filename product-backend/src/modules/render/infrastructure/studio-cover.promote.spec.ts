import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  promoteThumbnailToStudioCover,
  resolveStudioCoverPath,
  studioCoverRelativePath,
} from './studio-cover.promote';
import { renderWorkspaceRoot } from './render-workspace';

describe('studio-cover.promote', () => {
  const root = join(tmpdir(), 'uxideoar-render-test-cover');
  const jobId = 'job-cover-1';
  const projectId = 'proj-cover-1';

  beforeAll(async () => {
    process.env.RENDER_WORKSPACE_DIR = root;
    await mkdir(join(root, jobId), { recursive: true });
    await writeFile(join(root, jobId, 'thumbnail.png'), Buffer.from([1, 2, 3, 4]));
  });

  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
    delete process.env.RENDER_WORKSPACE_DIR;
  });

  it('copies the job thumbnail into studio-covers/{projectId}/cover.png', async () => {
    const result = await promoteThumbnailToStudioCover({
      projectId,
      jobId,
      thumbnailRelativePath: 'thumbnail.png',
    });
    expect(result).not.toBeNull();
    expect(result!.storedPath).toBe(studioCoverRelativePath(projectId));
    expect(result!.byteSize).toBe(4);

    const absolute = resolveStudioCoverPath(result!.storedPath);
    expect(absolute).toBe(join(renderWorkspaceRoot(), result!.storedPath));
    expect(await readFile(absolute!)).toEqual(Buffer.from([1, 2, 3, 4]));
  });

  it('returns null when the thumbnail path is not deliverable', async () => {
    await expect(
      promoteThumbnailToStudioCover({
        projectId,
        jobId,
        thumbnailRelativePath: '../escape.png',
      }),
    ).resolves.toBeNull();
  });
});
