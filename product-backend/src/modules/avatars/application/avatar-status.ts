import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { isCandidateSlot } from '../domain/avatar-shot-catalog';
import { isAvatarReady } from './avatar.view';

const BUSY = new Set(['queued', 'generating']);

/** draft | generating | ready, from the shots (AV-2.6 progress, gallery badge). */
export const avatarStatusOf = (
  shots: readonly { slot: string; status: string }[],
): string => {
  if (shots.some(shot => BUSY.has(shot.status))) return 'generating';
  return isAvatarReady(shots.filter(shot => !isCandidateSlot(shot.slot)))
    ? 'ready'
    : 'draft';
};

export const refreshAvatarStatus = async (
  prisma: PrismaService,
  avatarId: string,
): Promise<void> => {
  const shots = await prisma.avatarShot.findMany({
    where: { avatarId },
    select: { slot: true, status: true },
  });
  await prisma.avatar.updateMany({
    where: { id: avatarId },
    data: { status: avatarStatusOf(shots) },
  });
};
