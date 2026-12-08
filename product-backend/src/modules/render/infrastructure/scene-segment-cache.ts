import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

/** Shared by every job of the workspace; the render retention sweep ages it out. */
export const SEGMENT_CACHE_FOLDER = '_segment-cache';
/** Stands for the output path in the key, so the same scene keys the same in every job. */
const OUTPUT_PLACEHOLDER = '<segment-output>';

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  );

/** sha256 of a file, streamed: clips run to tens of megabytes. */
const fileDigest = (path: string): Promise<string | null> =>
  new Promise(resolve => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', chunk => hash.update(chunk))
      .on('error', () => resolve(null))
      .on('end', () => resolve(hash.digest('hex')));
  });

/**
 * Key of a scene segment: its ffmpeg arguments with each input file read by
 * content, not path. The last frame a clip holds is extracted again in every
 * job folder; by content it still keys the same, and a redrawn clip does not.
 */
export const segmentCacheKey = async (
  args: readonly string[],
): Promise<string> => {
  const hash = createHash('sha256');
  for (const [position, arg] of args.entries()) {
    const digest = args[position - 1] === '-i' ? await fileDigest(arg) : null;
    hash.update(digest ?? arg).update('\0');
  }
  return hash.digest('hex');
};

export interface CachedSegment {
  readonly path: string;
  /** True when an earlier render had already encoded this scene. */
  readonly isReused: boolean;
}

/**
 * Encodes one scene once. `buildArgs` gets the output path; ffmpeg writes to
 * a temporary name that becomes `<key>.mp4` only after it exits cleanly, so a
 * render killed halfway never leaves a truncated segment to reuse.
 */
export const cachedSegment = async (
  cacheDirectory: string,
  buildArgs: (outputPath: string) => string[],
  runFfmpeg: (args: readonly string[]) => Promise<void>,
): Promise<CachedSegment> => {
  await mkdir(cacheDirectory, { recursive: true });
  const key = await segmentCacheKey(buildArgs(OUTPUT_PLACEHOLDER));
  const segmentPath = join(cacheDirectory, `${key}.mp4`);
  if (await exists(segmentPath)) return { path: segmentPath, isReused: true };
  const pendingPath = join(cacheDirectory, `${key}.${process.pid}.pending.mp4`);
  try {
    await runFfmpeg(buildArgs(pendingPath));
    await rename(pendingPath, segmentPath);
  } finally {
    await rm(pendingPath, { force: true });
  }
  return { path: segmentPath, isReused: false };
};
