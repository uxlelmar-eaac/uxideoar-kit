import { Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  MAX_PROGRESS_STEPS,
  type ProgressStep,
} from '../domain/research-progress';

export interface ProgressHandle {
  done(detail?: string): void;
  fail(detail: string): void;
}

type PersistSteps = (steps: ProgressStep[]) => Promise<unknown>;

/**
 * The live log of one run. Every change is written to the row that owns it
 * (which also keeps it from looking stale) so the polling workshop shows it.
 * Writes are chained so parallel source reads land in order.
 */
export class RunProgress {
  private readonly logger = new Logger(RunProgress.name);
  private readonly steps: ProgressStep[] = [];
  private writes: Promise<void> = Promise.resolve();

  constructor(
    private readonly persist: PersistSteps,
    private readonly owner: string,
  ) {}

  static forResearch(prisma: PrismaService, researchId: string): RunProgress {
    return new RunProgress(
      progress =>
        prisma.research.update({
          where: { id: researchId },
          data: { progress: progress as unknown as Prisma.InputJsonValue },
        }),
      `research ${researchId}`,
    );
  }

  step(label: string): ProgressHandle {
    const step = this.push(label, 'running', null);
    const finish = (state: 'done' | 'failed', detail: string | null) => {
      if (step.state !== 'running') return;
      step.state = state;
      step.detail = detail;
      step.endedAt = new Date().toISOString();
      this.save();
    };
    return {
      done: detail => finish('done', detail ?? null),
      fail: detail => finish('failed', detail),
    };
  }

  note(label: string, detail?: string): void {
    this.push(label, 'info', detail ?? null);
  }

  /** Waits for the pending writes; the run calls it before its final update. */
  flush(): Promise<void> {
    return this.writes;
  }

  private push(
    label: string,
    state: ProgressStep['state'],
    detail: string | null,
  ): ProgressStep {
    const now = new Date().toISOString();
    const step: ProgressStep = {
      id: (this.steps.at(-1)?.id ?? 0) + 1,
      label,
      state,
      detail,
      startedAt: now,
      endedAt: state === 'info' ? now : null,
    };
    this.steps.push(step);
    if (this.steps.length > MAX_PROGRESS_STEPS) this.steps.shift();
    this.save();
    return step;
  }

  private save(): void {
    const snapshot = this.steps.map(step => ({ ...step }));
    this.writes = this.writes
      .then(() => this.persist(snapshot).then(() => undefined))
      .catch((error: unknown) => {
        this.logger.warn(
          `Could not save progress of ${this.owner}: ${error instanceof Error ? error.message : String(error)}`,
        );
      });
  }
}
