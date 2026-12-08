import { NotFoundException } from '@nestjs/common';
import type { Avatar, AvatarShot } from '@prisma/client';
import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';

export const BUSY = ['queued', 'generating'];

export const findShot = async (
  prisma: PrismaService,
  avatarId: string,
  shotId: string,
): Promise<AvatarShot> => {
  const shot = await prisma.avatarShot.findFirst({
    where: { id: shotId, avatarId },
  });
  if (!shot) throw new NotFoundException('Toma no encontrada.');
  return shot;
};

/** Brand colours of the default kit when the avatar follows the brand. */
export const brandStyleOf = async (
  prisma: PrismaService,
  avatar: Avatar,
): Promise<string | null> => {
  if (!avatar.styleFromBrand) return null;
  const kit = await prisma.brandKit.findFirst({
    where: { ownerId: avatar.ownerId, isDefault: true },
  });
  const colours = [kit?.primaryColor, kit?.accentColor].filter(Boolean);
  return colours.length > 0
    ? `use the brand colours ${colours.join(' and ')} in the outfit`
    : null;
};

/** A free shot keeps its own prompt; only the correction changes. */
export const withNote = (prompt: string, note: string | null): string => {
  const base = prompt.replace(/\. Correction: [^]*?(?=\. same scale|$)/, '');
  return note
    ? base.replace('. same scale', `. Correction: ${note}. same scale`)
    : base;
};
