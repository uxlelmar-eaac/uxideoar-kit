import { waitForDatabase } from './wait-for-database';

describe('waitForDatabase', () => {
  it('returns on the first successful probe', async () => {
    const client = {
      $connect: jest.fn(() => Promise.resolve()),
      $disconnect: jest.fn(() => Promise.resolve()),
      $queryRaw: jest.fn(() => Promise.resolve([{ '?column?': 1 }])),
    };

    await expect(waitForDatabase(client, { maxAttempts: 3 })).resolves.toBeUndefined();
    expect(client.$connect).toHaveBeenCalledTimes(1);
    expect(client.$disconnect).not.toHaveBeenCalled();
  });

  it('retries after P1001-style failures and then succeeds', async () => {
    const sleeps: number[] = [];
    const retries: number[] = [];
    const client = {
      $connect: jest
        .fn()
        .mockRejectedValueOnce(new Error("Can't reach database server"))
        .mockResolvedValue(undefined),
      $disconnect: jest.fn(() => Promise.resolve()),
      $queryRaw: jest.fn(() => Promise.resolve([{ '?column?': 1 }])),
    };

    await waitForDatabase(client, {
      maxAttempts: 3,
      initialDelayMs: 10,
      maxDelayMs: 100,
      sleep: async ms => {
        sleeps.push(ms);
      },
      onRetry: ({ attempt }) => {
        retries.push(attempt);
      },
    });

    expect(retries).toEqual([1]);
    expect(sleeps).toEqual([10]);
    expect(client.$connect).toHaveBeenCalledTimes(2);
    expect(client.$disconnect).toHaveBeenCalledTimes(1);
  });

  it('throws the last error when all attempts fail', async () => {
    const boom = new Error('still down');
    const client = {
      $connect: jest.fn(() => Promise.reject(boom)),
      $disconnect: jest.fn(() => Promise.resolve()),
      $queryRaw: jest.fn(),
    };

    await expect(
      waitForDatabase(client, {
        maxAttempts: 2,
        initialDelayMs: 1,
        sleep: async () => undefined,
      }),
    ).rejects.toBe(boom);
    expect(client.$connect).toHaveBeenCalledTimes(2);
    expect(client.$queryRaw).not.toHaveBeenCalled();
  });
});
