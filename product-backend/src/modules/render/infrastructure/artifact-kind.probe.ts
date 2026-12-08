import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  RENDER_ARTIFACT_KIND,
  type RenderArtifact,
} from '../domain/render-job.type';

let baseKindReady = false;

/**
 * VIDEO_BASE joins the enum with migration 20261120230000_subtitle_styles.
 * Until it is applied the row is left out (the file `video.base.mp4` is still
 * on disk, and the final pass finds it there). Only a yes is cached.
 */
export const storableArtifacts = async (
  prisma: Pick<PrismaService, '$queryRaw'>,
  artifacts: readonly RenderArtifact[],
): Promise<readonly RenderArtifact[]> => {
  if (
    !artifacts.some(
      artifact => artifact.kind === RENDER_ARTIFACT_KIND.VIDEO_BASE,
    )
  )
    return artifacts;
  if (!baseKindReady) {
    const rows = await prisma.$queryRaw<{ ok: number }[]>`
        SELECT 1 AS ok FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
        WHERE t.typname = 'RenderArtifactKind' AND e.enumlabel = 'VIDEO_BASE'`.catch(
      () => [],
    );
    baseKindReady = rows.length > 0;
  }
  return baseKindReady
    ? artifacts
    : artifacts.filter(
        artifact => artifact.kind !== RENDER_ARTIFACT_KIND.VIDEO_BASE,
      );
};
