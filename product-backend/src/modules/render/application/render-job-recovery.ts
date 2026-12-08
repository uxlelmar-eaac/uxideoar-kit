import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { RenderJobRecoveryRepository } from '../infrastructure/render-job-recovery.repository';
import { renderWorkspaceRoot } from '../infrastructure/render-workspace';

export const DEFAULT_STALE_MINUTES = 60;
const SWEEP_INTERVAL_MS = 10 * 60_000;

/** Shown to the owner in the library, next to the Retry button. */
export const INTERRUPTED_REASON =
  'El render se interrumpió (el servidor se reinició o dejó de responder). Reinténtalo.';

/** `0` disables the recovery. */
export const staleMinutes = (): number => {
  const raw = process.env.RENDER_STALE_MINUTES;
  if (raw === undefined || raw.trim() === '') return DEFAULT_STALE_MINUTES;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 0 ? value : DEFAULT_STALE_MINUTES;
};

/** True when this machine's workspace holds the job: this worker was rendering it. */
const renderedHere = (jobId: string): boolean =>
  existsSync(join(renderWorkspaceRoot(), jobId));

/**
 * A container restart mid-render leaves the job `RUNNING` forever: nobody
 * renders it, the owner cannot retry it and it counts against their queue.
 * Where the worker runs, jobs without progress for `RENDER_STALE_MINUTES` are
 * failed at boot and every ten minutes. At boot, the `RUNNING` jobs whose
 * directory is in this worker's workspace are failed at once: this process
 * just started, so nothing here is rendering them. Jobs of another worker
 * sharing the database have no directory here and are left alone.
 */
@Injectable()
export class RenderJobRecovery implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RenderJobRecovery.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly repository: RenderJobRecoveryRepository,
    private readonly now: () => number = Date.now,
    private readonly isLocal: (jobId: string) => boolean = renderedHere,
  ) {}

  onModuleInit(): void {
    if (process.env.RENDER_WORKER_ENABLED === 'false' || staleMinutes() === 0)
      return;
    void this.failOrphans(new Date(this.now())).then(() => this.sweep());
    this.timer = setInterval(() => void this.sweep(), SWEEP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Fails the jobs this worker left `RUNNING` when it stopped, claimed before `bootedAt`. */
  async failOrphans(bootedAt: Date): Promise<number> {
    try {
      const running = await this.repository.listRunningBefore(bootedAt);
      const orphans = running.filter(id => this.isLocal(id));
      const failed = await this.repository.failRunning(
        orphans,
        bootedAt,
        INTERRUPTED_REASON,
      );
      if (failed > 0) {
        this.logger.warn(`Failed ${failed} renders interrupted by a restart`);
      }
      return failed;
    } catch (error) {
      this.logger.error(
        `Orphan render recovery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    }
  }

  async sweep(): Promise<number> {
    const minutes = staleMinutes();
    if (minutes === 0) return 0;
    try {
      const cutoff = new Date(this.now() - minutes * 60_000);
      const failed = await this.repository.failStaleRunning(
        cutoff,
        INTERRUPTED_REASON,
      );
      if (failed > 0) {
        this.logger.warn(
          `Failed ${failed} renders with no progress for ${minutes} minutes`,
        );
      }
      return failed;
    } catch (error) {
      this.logger.error(
        `Stale render recovery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 0;
    }
  }
}
