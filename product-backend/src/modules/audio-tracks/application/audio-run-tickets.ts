import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

/** How long a finished run stays available to its ticket. */
const KEEP_MS = 10 * 60_000;
const MAX_ENTRIES = 200;

export interface RunPending {
  readonly status: 'pending';
  readonly ticket: string;
  readonly retryAfterMs: number;
}

interface RunEntry {
  readonly ownerId: number;
  readonly key: string;
  readonly createdAt: number;
  finished: boolean;
  result?: unknown;
  error?: Error;
  readonly done: Promise<void>;
}

/**
 * Keeps a take or a "generate everything" run going after its HTTP request gives up. A local
 * clone on a CPU narrates at ~10 s per second of audio, longer than the web proxy waits, so the
 * request answers with a ticket and the client asks again. The same owner and key share the
 * run while it is in flight, so a double click does not record twice; once it ends, the next
 * request starts a new run (a new take).
 */
@Injectable()
export class AudioRunTickets {
  private readonly entries = new Map<string, RunEntry>();

  /** Starts `work` unless the same owner and key are already running; returns the ticket. */
  start(ownerId: number, key: string, work: () => Promise<unknown>): string {
    this.prune();
    for (const [ticket, entry] of this.entries) {
      if (!entry.finished && entry.ownerId === ownerId && entry.key === key)
        return ticket;
    }
    const ticket = randomUUID();
    const entry: RunEntry = {
      ownerId,
      key,
      createdAt: Date.now(),
      finished: false,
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
        )
        .finally(() => {
          entry.finished = true;
        }),
    };
    this.entries.set(ticket, entry);
    return ticket;
  }

  /**
   * The result once ready within `waitMs`, or `pending` while it still runs. A failure is
   * thrown to the first caller that sees it and then forgotten.
   */
  async wait<T>(
    ownerId: number,
    ticket: string,
    waitMs: number,
    retryAfterMs: number,
  ): Promise<{ done: true; result: T } | { done: false; pending: RunPending }> {
    const entry = this.entries.get(ticket);
    if (!entry || entry.ownerId !== ownerId) {
      throw new NotFoundException(
        'Ese trabajo de audio ya no existe; vuelve a pedirlo.',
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
    if (!entry.finished) {
      return {
        done: false,
        pending: { status: 'pending', ticket, retryAfterMs },
      };
    }
    if (entry.error) {
      this.entries.delete(ticket);
      throw entry.error;
    }
    return { done: true, result: entry.result as T };
  }

  private prune(): void {
    const now = Date.now();
    for (const [ticket, entry] of this.entries) {
      if (entry.finished && now - entry.createdAt > KEEP_MS)
        this.entries.delete(ticket);
    }
    for (const [ticket, entry] of this.entries) {
      if (this.entries.size < MAX_ENTRIES) break;
      if (entry.finished) this.entries.delete(ticket);
    }
  }
}
