import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { linkStudioDelivery } from './studio-delivery.link';

const prismaWith = (opts: { owned: boolean; coverKind?: string }) => {
  const upsert = jest.fn().mockResolvedValue({});
  const prisma = {
    studioProject: {
      findFirst: jest.fn().mockResolvedValue(opts.owned ? { id: 'p1' } : null),
    },
    projectArtifact: {
      upsert,
      findFirst: jest
        .fn()
        .mockResolvedValue(opts.coverKind ? { kind: opts.coverKind } : null),
    },
  } as unknown as PrismaService;
  return { prisma, upsert };
};

type UpsertArg = { create: Record<string, unknown> };
const createOf = (upsert: jest.Mock, call: number): Record<string, unknown> =>
  (upsert.mock.calls[call] as [UpsertArg])[0].create;

describe('linkStudioDelivery', () => {
  it('marks the Video stage and a pending cover for a studio render', async () => {
    const { prisma, upsert } = prismaWith({ owned: true });
    await expect(
      linkStudioDelivery(prisma, { id: 'j1', studioProjectId: 'p1' }, 7),
    ).resolves.toBe(true);
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(createOf(upsert, 0)).toMatchObject({
      projectId: 'p1',
      readyKey: 'out/final.mp4',
      kind: 'render_job',
      renderJobId: 'j1',
      textContent: 'j1',
    });
    expect(createOf(upsert, 1)).toMatchObject({
      readyKey: 'cover.png',
      kind: 'cover_pending',
    });
  });

  it('keeps a cover the user already has', async () => {
    const { prisma, upsert } = prismaWith({ owned: true, coverKind: 'image' });
    await linkStudioDelivery(prisma, { id: 'j1', studioProjectId: 'p1' }, 7);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('ignores workshop renders, foreign projects and jobs without a project', async () => {
    const foreign = prismaWith({ owned: false });
    await expect(
      linkStudioDelivery(
        foreign.prisma,
        { id: 'j1', studioProjectId: 'p1' },
        7,
      ),
    ).resolves.toBe(false);
    const workshop = prismaWith({ owned: true });
    await expect(
      linkStudioDelivery(
        workshop.prisma,
        { id: 'j1', studioProjectId: 'p1', videoId: 'v1' },
        7,
      ),
    ).resolves.toBe(false);
    await expect(
      linkStudioDelivery(
        workshop.prisma,
        { id: 'j1', studioProjectId: null },
        7,
      ),
    ).resolves.toBe(false);
    expect(foreign.upsert).not.toHaveBeenCalled();
    expect(workshop.upsert).not.toHaveBeenCalled();
  });
});
