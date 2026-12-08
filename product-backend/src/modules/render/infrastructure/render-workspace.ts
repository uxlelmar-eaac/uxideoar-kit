import { resolve, sep } from 'node:path';
import { rendersDir } from '../../../common/infrastructure/object-storage/storage-paths';

/** Root of the render workspace; the only place artifacts may live. */
export const renderWorkspaceRoot = (): string => rendersDir();

/**
 * Turns the stored relative path into an absolute one, refusing anything that
 * escapes the job directory. A null result means "not deliverable" and the
 * caller answers 404, so a tampered row never reads the disk.
 */
export const resolveArtifactPath = (jobId: string, relativePath: string): string | null => {
  const root = resolve(renderWorkspaceRoot());
  const jobDirectory = resolve(root, jobId);
  const absolute = resolve(jobDirectory, relativePath);

  const insideJob = absolute === jobDirectory || absolute.startsWith(jobDirectory + sep);
  const insideRoot = absolute.startsWith(root + sep);
  return insideJob && insideRoot ? absolute : null;
};

/** Content type the browser needs to play or download each artifact kind. */
export const contentTypeForArtifact = (kind: string): string => {
  switch (kind) {
    case 'VIDEO':
      return 'video/mp4';
    case 'THUMBNAIL':
      return 'image/png';
    case 'MANIFEST':
      return 'application/json';
    case 'SUBTITLES':
      return 'application/x-subrip';
    default:
      return 'application/octet-stream';
  }
};
