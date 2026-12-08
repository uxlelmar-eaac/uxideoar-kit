import {
  INTERRUPTED_RESEARCH,
  INTERRUPTED_SOURCE,
  RESEARCH_STALE_MINUTES,
  ResearchRecovery,
} from './research-recovery';

describe('ResearchRecovery', () => {
  const NOW = new Date('2026-11-13T05:00:00Z');
  const prisma = {
    research: { updateMany: jest.fn() },
    researchSource: { updateMany: jest.fn() },
    $transaction: jest.fn((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
  };
  const recovery = new ResearchRecovery(prisma as never);

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(NOW);
    prisma.research.updateMany.mockResolvedValue({ count: 1 });
    prisma.researchSource.updateMany.mockResolvedValue({ count: 0 });
  });

  afterEach(() => jest.useRealTimers());

  it('fails every run left RUNNING by a restart at boot', async () => {
    await recovery.onApplicationBootstrap();
    expect(prisma.research.updateMany).toHaveBeenCalledWith({
      where: { status: 'RUNNING', updatedAt: { lt: NOW } },
      data: { status: 'FAILED', lastError: INTERRUPTED_RESEARCH },
    });
    expect(prisma.researchSource.updateMany).toHaveBeenCalledWith({
      where: { status: 'PENDING', updatedAt: { lt: NOW } },
      data: { status: 'FAILED', error: INTERRUPTED_SOURCE },
    });
  });

  it('only fails the owner work with no progress for the stale window', async () => {
    const cutoff = new Date(NOW.getTime() - RESEARCH_STALE_MINUTES * 60_000);
    await expect(recovery.failStale(7)).resolves.toBe(1);
    expect(prisma.research.updateMany).toHaveBeenCalledWith({
      where: { ownerId: 7, status: 'RUNNING', updatedAt: { lt: cutoff } },
      data: { status: 'FAILED', lastError: INTERRUPTED_RESEARCH },
    });
    expect(prisma.researchSource.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'PENDING',
        updatedAt: { lt: cutoff },
        research: { ownerId: 7 },
      },
      data: { status: 'FAILED', error: INTERRUPTED_SOURCE },
    });
  });

  it('never breaks boot when the database is unreachable', async () => {
    prisma.$transaction.mockRejectedValueOnce(new Error('down'));
    await expect(recovery.onApplicationBootstrap()).resolves.toBeUndefined();
  });
});
