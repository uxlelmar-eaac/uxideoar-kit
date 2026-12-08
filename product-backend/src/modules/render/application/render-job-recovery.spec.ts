import { RenderJobRecoveryRepository } from '../infrastructure/render-job-recovery.repository';
import {
  INTERRUPTED_REASON,
  RenderJobRecovery,
  staleMinutes,
} from './render-job-recovery';

describe('RenderJobRecovery', () => {
  const now = Date.UTC(2026, 10, 12, 12, 0, 0);

  it('fails running jobs without progress for the stale window', async () => {
    const failStaleRunning = jest.fn(() => Promise.resolve(2));
    const recovery = new RenderJobRecovery(
      { failStaleRunning } as unknown as RenderJobRecoveryRepository,
      () => now,
    );

    await expect(recovery.sweep()).resolves.toBe(2);
    expect(failStaleRunning).toHaveBeenCalledWith(
      new Date(now - 60 * 60_000),
      INTERRUPTED_REASON,
    );
  });

  it('never throws when the database is down', async () => {
    const recovery = new RenderJobRecovery({
      failStaleRunning: () => Promise.reject(new Error('db down')),
    } as unknown as RenderJobRecoveryRepository);
    await expect(recovery.sweep()).resolves.toBe(0);
  });

  it('reads the window and lets zero disable it', () => {
    const previous = process.env.RENDER_STALE_MINUTES;
    process.env.RENDER_STALE_MINUTES = '0';
    expect(staleMinutes()).toBe(0);
    process.env.RENDER_STALE_MINUTES = 'x';
    expect(staleMinutes()).toBe(60);
    if (previous === undefined) delete process.env.RENDER_STALE_MINUTES;
    else process.env.RENDER_STALE_MINUTES = previous;
  });

  it('fails at boot only the running jobs left in this worker workspace', async () => {
    const booted = new Date(now);
    const listRunningBefore = jest.fn(() =>
      Promise.resolve(['mine', 'remote']),
    );
    const failRunning = jest.fn(() => Promise.resolve(1));
    const recovery = new RenderJobRecovery(
      {
        listRunningBefore,
        failRunning,
      } as unknown as RenderJobRecoveryRepository,
      () => now,
      id => id === 'mine',
    );

    await expect(recovery.failOrphans(booted)).resolves.toBe(1);
    expect(listRunningBefore).toHaveBeenCalledWith(booted);
    expect(failRunning).toHaveBeenCalledWith(
      ['mine'],
      booted,
      INTERRUPTED_REASON,
    );
  });

  it('never throws when the orphan lookup fails', async () => {
    const recovery = new RenderJobRecovery({
      listRunningBefore: () => Promise.reject(new Error('db down')),
    } as unknown as RenderJobRecoveryRepository);
    await expect(recovery.failOrphans(new Date(now))).resolves.toBe(0);
  });
});
