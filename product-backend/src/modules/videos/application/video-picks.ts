import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** Studio tools a video links by id (presenter, avatar, scenes): chosen once, used by every render. */
export interface VideoPicks {
  presenterId?: string | null;
  avatarId?: string | null;
  storyboardId?: string | null;
}

/** Checks the picked presenter and avatar belong to the owner; returns the columns to write. */
export async function ownedVideoPicks(
  prisma: PrismaService,
  ownerId: number,
  picks: VideoPicks,
): Promise<VideoPicks> {
  const data: VideoPicks = {};
  if (picks.presenterId !== undefined) {
    if (picks.presenterId !== null) {
      const presenter = await prisma.presenter.findFirst({
        where: { id: picks.presenterId, ownerId },
        select: { id: true },
      });
      if (!presenter) throw new NotFoundException('Presenter not found.');
    }
    data.presenterId = picks.presenterId;
  }
  if (picks.avatarId !== undefined) {
    if (picks.avatarId !== null) {
      const avatar = await prisma.avatar.findFirst({
        where: { id: picks.avatarId, ownerId },
        select: { id: true },
      });
      if (!avatar) throw new NotFoundException('Avatar not found.');
    }
    data.avatarId = picks.avatarId;
  }
  if (picks.storyboardId !== undefined) {
    if (picks.storyboardId !== null) {
      const storyboard = await prisma.storyboard.findFirst({
        where: { id: picks.storyboardId, ownerId },
        select: { id: true },
      });
      if (!storyboard) throw new NotFoundException('Storyboard not found.');
    }
    data.storyboardId = picks.storyboardId;
  }
  return data;
}
