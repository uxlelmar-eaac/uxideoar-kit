/**
 * In-memory job queue with a concurrency cap. Results live in a temporary
 * folder and expire after an hour; the backend copies each clip into its own
 * library as soon as it is done, so nothing here needs to survive a restart.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type JobStatus = 'queued' | 'running' | 'done' | 'failed';

export interface JobOutcome {
  readonly seconds: number;
  readonly framesPerSecond: number;
}

export interface Job {
  readonly id: string;
  readonly task: string;
  readonly createdAt: number;
  status: JobStatus;
  error?: string;
  outcome?: JobOutcome;
  readonly resultPath: string;
}

export type JobWork = (resultPath: string) => Promise<JobOutcome>;

const JOB_TTL_MS = 60 * 60 * 1000;

export class JobQueue {
  private readonly jobs = new Map<string, Job>();
  private readonly waiting: Array<{ job: Job; work: JobWork }> = [];
  private running = 0;
  private readonly sweeper: NodeJS.Timeout;
  private readonly concurrency: number;
  private readonly folder: string;
  private readonly now: () => number;

  constructor(concurrency: number, folder: string = join(tmpdir(), 'uxideoar-motion'), now: () => number = Date.now) {
    this.concurrency = concurrency;
    this.folder = folder;
    this.now = now;
    this.sweeper = setInterval(() => void this.sweep(), 5 * 60 * 1000);
    this.sweeper.unref();
  }

  async submit(task: string, work: JobWork): Promise<Job> {
    await mkdir(this.folder, { recursive: true });
    const id = randomUUID();
    const job: Job = { id, task, createdAt: this.now(), status: 'queued', resultPath: join(this.folder, `${id}.mp4`) };
    this.jobs.set(id, job);
    this.waiting.push({ job, work });
    this.pump();
    return job;
  }

  get(id: string): Job | undefined {
    return this.jobs.get(id);
  }

  get pending(): number {
    return this.waiting.length + this.running;
  }

  /** Waits for every queued and running job; used by tests and on shutdown. */
  async drain(): Promise<void> {
    while (this.pending > 0) await new Promise((resolve) => setTimeout(resolve, 20));
  }

  close(): void {
    clearInterval(this.sweeper);
  }

  private pump(): void {
    while (this.running < this.concurrency && this.waiting.length > 0) {
      const next = this.waiting.shift()!;
      this.running += 1;
      next.job.status = 'running';
      void next
        .work(next.job.resultPath)
        .then((outcome) => {
          next.job.outcome = outcome;
          next.job.status = 'done';
        })
        .catch((error: unknown) => {
          next.job.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
          next.job.status = 'failed';
        })
        .finally(() => {
          this.running -= 1;
          this.pump();
        });
    }
  }

  private async sweep(): Promise<void> {
    const limit = this.now() - JOB_TTL_MS;
    for (const job of this.jobs.values()) {
      if (job.createdAt >= limit || job.status === 'running' || job.status === 'queued') continue;
      this.jobs.delete(job.id);
      await rm(job.resultPath, { force: true });
    }
  }
}
