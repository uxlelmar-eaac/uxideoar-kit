import { copyFile, mkdir, stat } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { renderWorkspaceRoot, resolveArtifactPath } from './render-workspace';

/** Relative path of the project cover under the render workspace root. */
export const studioCoverRelativePath = (projectId: string): string =>
  join('studio-covers', projectId, 'cover.png');

/**
 * Absolute path for a stored studio cover, or null if the path escapes the
 * workspace (tampered storedPath).
 */
export const resolveStudioCoverPath = (storedPath: string): string | null => {
  const root = resolve(renderWorkspaceRoot());
  const absolute = resolve(root, storedPath);
  const inside = absolute === root || absolute.startsWith(root + sep);
  return inside ? absolute : null;
};

/**
 * Copies the job THUMBNAIL into `studio-covers/{projectId}/cover.png`.
 * Returns relative path + byte size, or null when no thumbnail is deliverable.
 */
export async function promoteThumbnailToStudioCover(input: {
  readonly projectId: string;
  readonly jobId: string;
  readonly thumbnailRelativePath: string;
}): Promise<{ storedPath: string; byteSize: number } | null> {
  const source = resolveArtifactPath(input.jobId, input.thumbnailRelativePath);
  if (!source) return null;

  const storedPath = studioCoverRelativePath(input.projectId);
  const destination = resolve(renderWorkspaceRoot(), storedPath);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(source, destination);
  const info = await stat(destination);
  return { storedPath, byteSize: info.size };
}
