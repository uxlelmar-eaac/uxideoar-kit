import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { AvatarQueueWorker, queueConcurrency } from './avatar-queue.worker';
import type { AvatarShotProcessor } from './avatar-shot.processor';

jest.mock('../infrastructure/avatar-storage', () => ({
  removeAvatarFile: jest.fn(() => Promise.resolve()),
}));

interface Row {
  id: string;
  status: string;
  ownerId: number;
}

describe('AvatarQueueWorker', () => {
  let rows: Row[];
  let runShot: jest.Mock;
  let deleteMany: jest.Mock;
  let findMany: jest.Mock;
  let worker: AvatarQueueWorker;
  const previous = process.env.AVATAR_QUEUE_CONCURRENCY;

  beforeEach(() => {
    rows = [
      { id: 'a1', status: 'queued', ownerId: 1 },
      { id: 'a2', status: 'queued', ownerId: 1 },
      { id: 'b1', status: 'queued', ownerId: 2 },
    ];
    runShot = jest.fn(() => new Promise(() => undefined));
    deleteMany = jest.fn(() => Promise.resolve({ count: 1 }));
    findMany = jest.fn(({ where }: { where: { status?: string } }) =>
      Promise.resolve(
        where.status === 'queued'
          ? rows
              .filter(row => row.status === 'queued')
              .map(row => ({ id: row.id, avatar: { ownerId: row.ownerId } }))
          : [{ id: 'old', avatarId: 'av', path: 'old.png' }],
      ),
    );
    const prisma = {
      avatarShot: {
        findMany,
        deleteMany,
        updateMany: jest.fn(
          ({ where }: { where: { id?: string; status: string } }) => {
            const hits = rows.filter(
              row =>
                (!where.id || row.id === where.id) &&
                row.status === where.status,
            );
            hits.forEach(
              row =>
                (row.status =
                  where.status === 'generating' ? 'queued' : 'generating'),
            );
            return Promise.resolve({ count: hits.length });
          },
        ),
      },
    } as unknown as PrismaService;
    worker = new AvatarQueueWorker(prisma, {
      process: runShot,
    } as unknown as AvatarShotProcessor);
  });

  afterAll(() => {
    if (previous === undefined) delete process.env.AVATAR_QUEUE_CONCURRENCY;
    else process.env.AVATAR_QUEUE_CONCURRENCY = previous;
  });

  it('runs one shot per user at a time, up to the global limit', async () => {
    process.env.AVATAR_QUEUE_CONCURRENCY = '4';

    await worker.tick();

    expect(runShot.mock.calls.map(([id]) => id as string)).toEqual([
      'a1',
      'b1',
    ]);
    expect(rows.find(row => row.id === 'a2')?.status).toBe('queued');
  });

  it('keeps the default limit of one shot at a time', async () => {
    delete process.env.AVATAR_QUEUE_CONCURRENCY;

    await worker.tick();

    expect(runShot).toHaveBeenCalledTimes(1);
    expect(queueConcurrency('9')).toBe(1);
    expect(queueConcurrency('3')).toBe(3);
  });

  it('deletes discarded shots older than seven days with their files', async () => {
    const now = new Date('2026-11-20T00:00:00Z');

    await expect(worker.sweep(now)).resolves.toBe(1);

    const [[query]] = findMany.mock.calls as [
      [{ where: { updatedAt: { lt: Date } } }],
    ];
    expect(query.where.updatedAt.lt.toISOString()).toBe(
      '2026-11-13T00:00:00.000Z',
    );
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['old'] } } });
  });
});
