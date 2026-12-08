import { renderArtifactUrl } from '../api/render-jobs.api';
import type { StagesProgress } from '../api/styles.api';

/**
 * Prefers the studio project cover (linked SUCCEEDED job THUMBNAIL) over the
 * watched job's own thumbnail when Entrega shows Final.
 */
export function projectCoverUrl(
  progress: StagesProgress | null | undefined,
  fallbackJobId: string | null | undefined,
): string | null {
  const coverStage = progress?.stages.find(
    (stage) =>
      stage.readyKey === 'cover.png' &&
      stage.done &&
      stage.job?.status === 'SUCCEEDED',
  );
  const coverJobId = coverStage?.job?.id ?? fallbackJobId;
  return coverJobId ? renderArtifactUrl(coverJobId, 'THUMBNAIL') : null;
}
