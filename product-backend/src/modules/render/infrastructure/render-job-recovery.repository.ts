import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { RENDER_JOB_STATUS } from '../domain/render-job.type';

@Injectable()
export class RenderJobRecoveryRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Fails `RUNNING` jobs with no progress since `cutoff`; returns how many. */
  async failStaleRunning(cutoff: Date, failureReason: string): Promise<number> {
    const { count } = await this.prisma.renderJob.updateMany({
      where: { status: RENDER_JOB_STATUS.RUNNING, updatedAt: { lt: cutoff } },
      data: { status: RENDER_JOB_STATUS.FAILED, failureReason },
    });
    return count;
  }

  /** Ids of the `RUNNING` jobs last touched before `cutoff`. */
  async listRunningBefore(cutoff: Date): Promise<string[]> {
    const rows = await this.prisma.renderJob.findMany({
      where: { status: RENDER_JOB_STATUS.RUNNING, updatedAt: { lt: cutoff } },
      select: { id: true },
    });
    return rows.map(row => row.id);
  }

  /** Fails these `RUNNING` jobs if nothing touched them since `cutoff`. */
  async failRunning(
    ids: readonly string[],
    cutoff: Date,
    failureReason: string,
  ): Promise<number> {
    if (ids.length === 0) return 0;
    const { count } = await this.prisma.renderJob.updateMany({
      where: {
        id: { in: [...ids] },
        status: RENDER_JOB_STATUS.RUNNING,
        updatedAt: { lt: cutoff },
      },
      data: { status: RENDER_JOB_STATUS.FAILED, failureReason },
    });
    return count;
  }
}
