import type {
  RenderArtifact as RenderArtifactRow,
  RenderJob as RenderJobRow,
} from '@prisma/client';
import type { RenderArtifact, RenderJob } from '../domain/render-job.type';
import type { RenderScene } from '../domain/render-storyboard';
import { audioSourceOf } from './render-job-audio.columns';
import { finishSourceOf } from './render-job-finish.columns';

export type RenderJobWithArtifacts = RenderJobRow & {
  artifacts: RenderArtifactRow[];
};

/**
 * The column is free-form JSON: anything that does not look like a scene list
 * is treated as "no storyboard" instead of breaking an old row.
 */
const readScenes = (value: unknown): RenderScene[] | null => {
  if (!Array.isArray(value)) {
    return null;
  }
  const scenes = value.filter(
    (entry): entry is RenderScene =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as RenderScene).text === 'string',
  );
  return scenes.length > 0 ? scenes : null;
};

const toArtifact = (row: RenderArtifactRow): RenderArtifact => ({
  kind: row.kind,
  relativePath: row.relativePath,
  byteSize: row.byteSize,
  checksumSha256: row.checksumSha256,
});

export const toDomain = (row: RenderJobWithArtifacts): RenderJob => ({
  id: row.id,
  organizationId: row.organizationId,
  ownerId: row.ownerId,
  status: row.status,
  source: {
    templateId: row.templateId,
    scriptText: row.scriptText,
    voiceEnabled: row.voiceEnabled,
    voiceId: row.voiceId,
    musicAssetId: row.musicAssetId,
    ...(row.narrationAssetId == null
      ? {}
      : { narrationAssetId: row.narrationAssetId }),
    ...(row.lookId == null ? {} : { lookId: row.lookId }),
    ...(row.visualStyleId == null ? {} : { visualStyleId: row.visualStyleId }),
    ...audioSourceOf(row),
    ...finishSourceOf(row),
  },
  styleId: row.styleId ?? null,
  studioProjectId: row.studioProjectId ?? null,
  ...(row.videoId == null ? {} : { videoId: row.videoId }),
  ...(row.cutId == null ? {} : { cutId: row.cutId }),
  scenes: readScenes(row.scenes),
  artifacts: row.artifacts.map(toArtifact),
  failureReason: row.failureReason,
  progress: row.progress,
  stage: row.stage,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export const toArtifactRow = (artifact: RenderArtifact) => ({
  kind: artifact.kind,
  relativePath: artifact.relativePath,
  byteSize: artifact.byteSize,
  checksumSha256: artifact.checksumSha256,
});
