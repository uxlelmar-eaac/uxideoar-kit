import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';

/** How long a finished test phrase stays available to its ticket. */
const KEEP_MS = 10 * 60_000;
const MAX_ENTRIES = 100;

interface PreviewEntry {
  readonly ownerId: number;
  readonly createdAt: number;
  result?: Buffer;
  error?: Error;
  readonly done: Promise<void>;
}

/**
 * Keeps a test phrase running after its HTTP request gives up. A cloned take on a CPU can
 * take longer than the proxies in front of the API wait, so the request answers with a
 * ticket and the client asks again until the audio is ready. Same owner and input share
 * one ticket, so a double click does not synthesize twice.
 */
@Injectable()
export class VoicePreviewWaiter {
  private readonly entries = new Map<string, PreviewEntry>();

  ticketFor(ownerId: number, input: unknown): string {
    return createHash('sha256')
      .update(`${ownerId}:${JSON.stringify(input)}`)
      .digest('hex')
      .slice(0, 32);
  }

  /** Starts the work unless the same ticket is already running or ready. */
  start(ownerId: number, ticket: string, work: () => Promise<Buffer>): void {
    this.prune();
    const current = this.entries.get(ticket);
    if (current && current.error === undefined) return;
    const entry: PreviewEntry = {
      ownerId,
      createdAt: Date.now(),
      done: Promise.resolve()
        .then(work)
        .then(
          result => {
            entry.result = result;
          },
          (error: unknown) => {
            entry.error =
              error instanceof Error ? error : new Error(String(error));
          },
        ),
    };
    this.entries.set(ticket, entry);
  }

  /**
   * The audio once ready within `waitMs`, or `null` while it is still running. A failure is
   * thrown once and forgotten, so asking again retries.
   */
  async wait(
    ownerId: number,
    ticket: string,
    waitMs: number,
  ): Promise<Buffer | null> {
    const entry = this.entries.get(ticket);
    if (!entry || entry.ownerId !== ownerId) {
      throw new NotFoundException(
        'Esa prueba de voz ya no existe; vuelve a pedirla.',
      );
    }
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([
      entry.done,
      new Promise<void>(resolve => {
        timer = setTimeout(resolve, waitMs);
      }),
    ]);
    clearTimeout(timer);
    if (entry.error !== undefined) {
      this.entries.delete(ticket);
      throw entry.error;
    }
    return entry.result ?? null;
  }

  private prune(): void {
    const now = Date.now();
    for (const [ticket, entry] of this.entries) {
      const finished = entry.result !== undefined || entry.error !== undefined;
      if (finished && now - entry.createdAt > KEEP_MS)
        this.entries.delete(ticket);
    }
    while (this.entries.size >= MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
  }
}
