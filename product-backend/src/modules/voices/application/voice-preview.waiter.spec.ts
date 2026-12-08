import { NotFoundException } from '@nestjs/common';
import { VoicePreviewWaiter } from './voice-preview.waiter';

const deferred = () => {
  let resolve!: (value: Buffer) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<Buffer>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
};

describe('VoicePreviewWaiter', () => {
  it('answers null while the take runs and the audio once it is ready', async () => {
    const waiter = new VoicePreviewWaiter();
    const take = deferred();
    const ticket = waiter.ticketFor(1, { voiceId: 'lib:a' });
    waiter.start(1, ticket, () => take.promise);

    await expect(waiter.wait(1, ticket, 5)).resolves.toBeNull();
    take.resolve(Buffer.from('mp3'));
    await expect(waiter.wait(1, ticket, 5)).resolves.toEqual(
      Buffer.from('mp3'),
    );
  });

  it('runs the same input once', async () => {
    const waiter = new VoicePreviewWaiter();
    const work = jest.fn(() => Promise.resolve(Buffer.from('a')));
    const ticket = waiter.ticketFor(1, { text: 'hola' });
    waiter.start(1, ticket, work);
    waiter.start(1, ticket, work);
    await waiter.wait(1, ticket, 50);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('throws a failure once and lets the next request retry', async () => {
    const waiter = new VoicePreviewWaiter();
    const ticket = waiter.ticketFor(1, {});
    waiter.start(1, ticket, () => Promise.reject(new Error('motor caído')));
    await expect(waiter.wait(1, ticket, 50)).rejects.toThrow('motor caído');
    await expect(waiter.wait(1, ticket, 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    waiter.start(1, ticket, () => Promise.resolve(Buffer.from('ok')));
    await expect(waiter.wait(1, ticket, 50)).resolves.toEqual(
      Buffer.from('ok'),
    );
  });

  it('hides a ticket from other users', async () => {
    const waiter = new VoicePreviewWaiter();
    const ticket = waiter.ticketFor(1, {});
    waiter.start(1, ticket, () => Promise.resolve(Buffer.from('x')));
    expect(waiter.ticketFor(2, {})).not.toBe(ticket);
    await expect(waiter.wait(2, ticket, 5)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
