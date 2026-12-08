import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { READY_SLOTS } from '../domain/avatar-shot-catalog';
import {
  clampScale,
  parsePlacement,
} from '../infrastructure/avatar-overlay.ffmpeg';

/** Status the overlay sweep picks up once the render job has succeeded. */
const WAITING_FOR_RENDER = 'pending';

/**
 * A video with a picked avatar gets it on each new render: the overlay is queued
 * with the default placement and the sweep composes it when the render ends.
 * An avatar still missing approved shots is skipped so the render never fails for it.
 */
export async function queueVideoAvatarOverlays(
  prisma: PrismaService,
  input: { ownerId: number; avatarId: string | null; renderJobIds: string[] },
): Promise<number> {
  if (!input.avatarId || input.renderJobIds.length === 0) return 0;
  const approved = await prisma.avatarShot.findMany({
    where: {
      avatarId: input.avatarId,
      status: 'approved',
      path: { not: null },
    },
    select: { slot: true },
  });
  const approvedSlots = new Set(approved.map(shot => shot.slot));
  if (READY_SLOTS.some(slot => !approvedSlots.has(slot))) return 0;
  const avatarId = input.avatarId;
  const queued = await prisma.avatarOverlay.createMany({
    data: input.renderJobIds.map(renderJobId => ({
      renderJobId,
      ownerId: input.ownerId,
      avatarId,
      placement: parsePlacement(undefined),
      scale: clampScale(undefined),
      jitter: true,
      segments: [],
      status: WAITING_FOR_RENDER,
    })),
    // A job that already carries a layer (burned-captions re-render) keeps it.
    skipDuplicates: true,
  });
  return queued.count;
}
