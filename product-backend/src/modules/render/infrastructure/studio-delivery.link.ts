import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** What the link needs from a freshly stored job. */
export interface StudioDeliveryJob {
  readonly id: string;
  readonly studioProjectId: string | null;
  readonly videoId?: string | null;
}

const VIDEO_KEY = 'out/final.mp4';
const COVER_KEY = 'cover.png';

/**
 * Points the project's Video stage at a studio render, whoever queued it (the
 * studio page or the agent): `out/final.mp4` becomes a `render_job` placeholder
 * that the worker promotes on success, and a missing cover waits for the thumbnail.
 * Workshop renders (`videoId`) and projects of another owner are left alone.
 */
export async function linkStudioDelivery(
  prisma: PrismaService,
  job: StudioDeliveryJob,
  ownerId: number | null,
): Promise<boolean> {
  const projectId = job.studioProjectId;
  if (!projectId || job.videoId || ownerId === null) return false;
  const owned = await prisma.studioProject.findFirst({
    where: { id: projectId, ownerId },
    select: { id: true },
  });
  if (!owned) return false;
  const video = {
    kind: 'render_job',
    renderJobId: job.id,
    textContent: job.id,
  };
  await prisma.projectArtifact.upsert({
    where: { projectId_readyKey: { projectId, readyKey: VIDEO_KEY } },
    create: { projectId, readyKey: VIDEO_KEY, ...video },
    update: video,
  });
  const cover = await prisma.projectArtifact.findFirst({
    where: { projectId, readyKey: COVER_KEY },
    select: { kind: true },
  });
  if (!cover || cover.kind === 'cover_pending') {
    const pending = {
      kind: 'cover_pending',
      renderJobId: job.id,
      textContent: job.id,
    };
    await prisma.projectArtifact.upsert({
      where: { projectId_readyKey: { projectId, readyKey: COVER_KEY } },
      create: { projectId, readyKey: COVER_KEY, ...pending },
      update: pending,
    });
  }
  return true;
}
