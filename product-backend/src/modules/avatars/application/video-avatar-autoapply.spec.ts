import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { READY_SLOTS } from '../domain/avatar-shot-catalog';
import { queueVideoAvatarOverlays } from './video-avatar-autoapply';

const prismaWith = (approvedSlots: readonly string[]) => {
  const createMany = jest.fn(({ data }: { data: unknown[] }) =>
    Promise.resolve({ count: data.length }),
  );
  const prisma = {
    avatarShot: {
      findMany: jest
        .fn()
        .mockResolvedValue(approvedSlots.map(slot => ({ slot }))),
    },
    avatarOverlay: { createMany },
  } as unknown as PrismaService;
  return { prisma, createMany };
};

describe('queueVideoAvatarOverlays', () => {
  it('queues a pending overlay with defaults for each new render', async () => {
    const { prisma, createMany } = prismaWith(READY_SLOTS);
    const queued = await queueVideoAvatarOverlays(prisma, {
      ownerId: 7,
      avatarId: 'avatar-1',
      renderJobIds: ['job-a', 'job-b'],
    });
    expect(queued).toBe(2);
    expect(createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          renderJobId: 'job-a',
          ownerId: 7,
          avatarId: 'avatar-1',
          status: 'pending',
          placement: 'corner-br',
          scale: 1,
          segments: [],
        }),
        expect.objectContaining({ renderJobId: 'job-b', status: 'pending' }),
      ],
      skipDuplicates: true,
    });
  });

  it('does nothing when the video has no avatar', async () => {
    const { prisma, createMany } = prismaWith(READY_SLOTS);
    const queued = await queueVideoAvatarOverlays(prisma, {
      ownerId: 7,
      avatarId: null,
      renderJobIds: ['job-a'],
    });
    expect(queued).toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });

  it('skips an avatar that still misses approved shots, so the render is untouched', async () => {
    const { prisma, createMany } = prismaWith(READY_SLOTS.slice(1));
    const queued = await queueVideoAvatarOverlays(prisma, {
      ownerId: 7,
      avatarId: 'avatar-1',
      renderJobIds: ['job-a'],
    });
    expect(queued).toBe(0);
    expect(createMany).not.toHaveBeenCalled();
  });
});
