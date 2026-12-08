import { NotFoundException } from '@nestjs/common';
import { AudioRunTickets } from './audio-run-tickets';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(ok => {
    resolve = ok;
  });
  return { promise, resolve };
};

describe('AudioRunTickets', () => {
  it('answers pending while the take runs and the result once it ends', async () => {
    const tickets = new AudioRunTickets();
    const take = deferred<{ id: string }>();
    const ticket = tickets.start(1, 'take:t1:b1', () => take.promise);

    await expect(tickets.wait(1, ticket, 5, 2000)).resolves.toEqual({
      done: false,
      pending: { status: 'pending', ticket, retryAfterMs: 2000 },
    });
    take.resolve({ id: 't1' });
    await expect(tickets.wait(1, ticket, 50, 2000)).resolves.toEqual({
      done: true,
      result: { id: 't1' },
    });
  });

  it('shares a run in flight but records a new take once the first ended', async () => {
    const tickets = new AudioRunTickets();
    const work = jest.fn(() => Promise.resolve('ok'));
    const first = tickets.start(1, 'take:t1:b1', work);
    expect(tickets.start(1, 'take:t1:b1', work)).toBe(first);
    await tickets.wait(1, first, 50, 1);
    const second = tickets.start(1, 'take:t1:b1', work);
    expect(second).not.toBe(first);
    await tickets.wait(1, second, 50, 1);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it('throws a failure once and forgets the ticket', async () => {
    const tickets = new AudioRunTickets();
    const ticket = tickets.start(1, 'all:t1', () =>
      Promise.reject(new Error('motor caído')),
    );
    await expect(tickets.wait(1, ticket, 50, 1)).rejects.toThrow('motor caído');
    await expect(tickets.wait(1, ticket, 5, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('hides a ticket from other users', async () => {
    const tickets = new AudioRunTickets();
    const ticket = tickets.start(1, 'all:t1', () => Promise.resolve('x'));
    await expect(tickets.wait(2, ticket, 5, 1)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
