import { Prisma } from '@prisma/client';
import { SubtitleReapplyQueue } from './subtitle-reapply.queue';

type Row = { videoId: string; ownerId: number; requestedAt: Date };

const missingTable = () =>
  new Prisma.PrismaClientKnownRequestError(
    'The table `subtitle_reapply_requests` does not exist',
    {
      code: 'P2021',
      clientVersion: 'test',
    },
  );

const setup = (options: { tableMissing?: boolean; rows?: Row[] } = {}) => {
  const rows = new Map((options.rows ?? []).map(row => [row.videoId, row]));
  const guard = <T>(value: () => T) =>
    options.tableMissing
      ? Promise.reject(missingTable())
      : Promise.resolve(value());
  const prisma = {
    subtitleReapply: {
      upsert: jest.fn(({ create }: { create: Row }) =>
        guard(() => rows.set(create.videoId, create)),
      ),
      findFirst: jest.fn(() =>
        guard(
          () =>
            [...rows.values()].sort(
              (a, b) => +a.requestedAt - +b.requestedAt,
            )[0] ?? null,
        ),
      ),
      findMany: jest.fn(({ where }: { where: { videoId: { in: string[] } } }) =>
        guard(() =>
          [...rows.values()].filter(row =>
            where.videoId.in.includes(row.videoId),
          ),
        ),
      ),
      deleteMany: jest.fn(({ where }: { where: Row }) =>
        guard(() => {
          const row = rows.get(where.videoId);
          if (row && +row.requestedAt === +where.requestedAt)
            rows.delete(where.videoId);
        }),
      ),
    },
    video: {
      findFirst: jest.fn(() => Promise.resolve({ id: 'v', brandKit: null })),
    },
    renderJob: {
      findMany: jest.fn(() =>
        Promise.resolve([
          {
            id: 'r1',
            templateId: 'vertical-reel',
            cutId: null,
            createdAt: new Date(),
          },
          {
            id: 'r2',
            templateId: 'explainer-horizontal',
            cutId: null,
            createdAt: new Date(),
          },
        ]),
      ),
    },
  };
  const renderJobs = {
    applySubtitles: jest.fn((id: string) =>
      id === 'r1'
        ? Promise.reject(new Error('files expired'))
        : Promise.resolve({}),
    ),
  };
  const resolver = { forVideo: jest.fn(() => Promise.resolve({ styles: {} })) };
  const queue = new SubtitleReapplyQueue(
    prisma as never,
    resolver as never,
    renderJobs as never,
  );
  return { queue, rows, prisma, renderJobs };
};

const settle = () => new Promise(resolve => setTimeout(resolve, 20));

describe('SubtitleReapplyQueue', () => {
  it('keeps going after a render fails', async () => {
    const { queue, renderJobs } = setup();
    const result = await queue.applyNow(1, 'v');
    expect(renderJobs.applySubtitles).toHaveBeenCalledTimes(2);
    expect(result.applied).toBe(1);
    expect(result.failed).toEqual([
      { renderId: 'r1', reason: 'files expired' },
    ]);
  });

  it('stores requests in the table and removes them when done', async () => {
    const { queue, rows, renderJobs } = setup();
    await queue.enqueue(1, ['v']);
    await settle();
    expect(renderJobs.applySubtitles).toHaveBeenCalledTimes(2);
    expect(rows.size).toBe(0);
  });

  it('resumes requests left by a restart', async () => {
    const { queue, rows, renderJobs } = setup({
      rows: [
        {
          videoId: 'v',
          ownerId: 1,
          requestedAt: new Date(Date.now() - 60_000),
        },
      ],
    });
    expect(await queue.isBusy('v')).toBe(true);
    queue.onApplicationBootstrap();
    await settle();
    expect(renderJobs.applySubtitles).toHaveBeenCalledTimes(2);
    expect(rows.size).toBe(0);
    expect(await queue.isBusy('v')).toBe(false);
  });

  it('falls back to memory while the migration is pending', async () => {
    const { queue, renderJobs } = setup({ tableMissing: true });
    await queue.enqueue(1, ['v']);
    await settle();
    expect(renderJobs.applySubtitles).toHaveBeenCalledTimes(2);
    expect(await queue.isBusy('v')).toBe(false);
  });
});
