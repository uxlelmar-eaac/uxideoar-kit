import { access, readFile } from 'node:fs/promises';
import { getObjectStorage } from '../../../common/infrastructure/object-storage/object-storage.accessor';
import { renderObjectKey } from '../../../common/infrastructure/object-storage/storage-keys';
import type { RenderArtifact } from '../domain/render-job.type';
import { contentTypeForArtifact, resolveArtifactPath } from './render-workspace';

const DURABLE_KINDS = new Set(['VIDEO', 'THUMBNAIL', 'SUBTITLES', 'MANIFEST', 'VIDEO_BASE']);

/**
 * Sube a R2 los artefactos duraderos al terminar un render.
 * En `STORAGE_DRIVER=local` no hace nada.
 */
export const syncRenderArtifactsToObjectStorage = async (
  jobId: string,
  artifacts: readonly RenderArtifact[],
): Promise<void> => {
  const storage = getObjectStorage();
  if (!storage || storage.driver() !== 'r2') return;

  await Promise.all(
    artifacts
      .filter((artifact) => DURABLE_KINDS.has(artifact.kind))
      .map(async (artifact) => {
        const absolute = resolveArtifactPath(jobId, artifact.relativePath);
        if (!absolute) return;
        const bytes = await readFile(absolute);
        await storage.put(
          renderObjectKey(jobId, artifact.relativePath),
          bytes,
          contentTypeForArtifact(artifact.kind),
        );
      }),
  );
};

/**
 * Garantiza una ruta local del artefacto: disco del job o descarga desde R2.
 */
export const ensureRenderArtifactLocal = async (
  jobId: string,
  relativePath: string,
): Promise<string | null> => {
  const absolute = resolveArtifactPath(jobId, relativePath);
  if (absolute) {
    try {
      await access(absolute);
      return absolute;
    } catch {
      // Continúa con R2.
    }
  }
  const storage = getObjectStorage();
  if (!storage || storage.driver() !== 'r2') return null;
  try {
    return await storage.ensureLocal(renderObjectKey(jobId, relativePath));
  } catch {
    return null;
  }
};
