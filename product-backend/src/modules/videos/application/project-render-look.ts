import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** Voice, look and visual style a workshop video starts with. */
export interface RenderLook {
  voiceId?: string | null;
  lookId?: string | null;
  visualStyleId?: string | null;
}

/**
 * What the project's last finished quick render used, so a workshop video made
 * from the project (or a social export) sounds and looks the same instead of
 * falling back to the default voice and the plain look.
 */
export const projectRenderLook = async (
  prisma: Pick<PrismaService, 'renderJob'>,
  ownerId: number,
  projectId: string,
): Promise<RenderLook> => {
  const job = await prisma.renderJob.findFirst({
    where: {
      ownerId,
      studioProjectId: projectId,
      status: 'SUCCEEDED',
      videoId: null,
    },
    orderBy: { createdAt: 'desc' },
    select: { voiceId: true, lookId: true, visualStyleId: true },
  });
  if (!job) return {};
  return {
    voiceId: job.voiceId,
    lookId: job.lookId,
    visualStyleId: job.visualStyleId,
  };
};
