import { Injectable } from '@nestjs/common';
import { spawn, type ChildProcess } from 'node:child_process';

const TERM_GRACE_MS = 2_000;
/** The failure reason column is capped at 500 characters; the tail holds the real cause. */
const STDERR_TAIL_CHARS = 300;

export type ProcessRunner = (
  command: string,
  args: readonly string[],
  options?: { signal?: AbortSignal },
) => Promise<void>;

/** Tracks the AbortController for the render (and TTS) child of one job. */
@Injectable()
export class JobProcessRegistry {
  private readonly controllers = new Map<string, AbortController>();

  /** Starts a new abort scope for a job; aborts any previous scope first. */
  begin(jobId: string): AbortSignal {
    this.abort(jobId);
    const controller = new AbortController();
    this.controllers.set(jobId, controller);
    return controller.signal;
  }

  /** Hard-cancels the active child(s) for this job. */
  abort(jobId: string): void {
    const controller = this.controllers.get(jobId);
    if (!controller) return;
    controller.abort();
    this.controllers.delete(jobId);
  }

  end(jobId: string): void {
    this.controllers.delete(jobId);
  }
}

function killChild(child: ChildProcess): void {
  if (child.killed || child.exitCode !== null) return;
  try {
    child.kill('SIGTERM');
  } catch {
    return;
  }
  setTimeout(() => {
    if (!child.killed && child.exitCode === null) {
      try {
        child.kill('SIGKILL');
      } catch {
        /* already gone */
      }
    }
  }, TERM_GRACE_MS).unref();
}

/**
 * Spawns a process to completion. When `signal` aborts, sends SIGTERM then
 * SIGKILL after a short grace period.
 */
export const runProcessWithSpawn: ProcessRunner = (command, args, options) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, [...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderrTail = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderrTail = (stderrTail + chunk.toString()).slice(-STDERR_TAIL_CHARS * 4);
    });
    const onAbort = (): void => killChild(child);
    if (options?.signal) {
      if (options.signal.aborted) {
        killChild(child);
      } else {
        options.signal.addEventListener('abort', onAbort, { once: true });
      }
    }
    child.on('error', (error) => {
      options?.signal?.removeEventListener('abort', onAbort);
      reject(error);
    });
    child.on('close', (code) => {
      options?.signal?.removeEventListener('abort', onAbort);
      if (options?.signal?.aborted) {
        reject(new Error(`${command} aborted`));
        return;
      }
      if (code === 0) {
        resolve();
        return;
      }
      const detail = stderrTail.trim().slice(-STDERR_TAIL_CHARS);
      reject(new Error(`${command} exited with code ${code}${detail ? `: ${detail}` : ''}`));
    });
  });
