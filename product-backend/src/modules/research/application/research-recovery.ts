import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

/** Longer than the slowest legitimate run: a subscription agent, its API fallback and the page reads. */
export const RESEARCH_STALE_MINUTES = 8;

/** Shown to the owner in the workshop, next to the Investigar button. */
export const INTERRUPTED_RESEARCH =
  'La investigación se interrumpió (el servidor se reinició o dejó de responder). Vuelve a pulsar Investigar.';
export const INTERRUPTED_SOURCE =
  'La lectura se interrumpió (el servidor se reinició). Reinténtalo.';

/**
 * A run lives inside its HTTP request: a restart mid-run leaves the research
 * `RUNNING` (and its links `PENDING`) forever, and the workshop keeps polling.
 * Whatever this process did not start is failed at boot; anything older than
 * `RESEARCH_STALE_MINUTES` is failed whenever the owner looks at it.
 */
@Injectable()
export class ResearchRecovery implements OnApplicationBootstrap {
  private readonly logger = new Logger(ResearchRecovery.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const failed = await this.failBefore(new Date());
      if (failed > 0)
        this.logger.warn(
          `Failed ${failed} research runs interrupted by a restart`,
        );
    } catch (error) {
      this.logger.error(
        `Research recovery failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /** Fails the owner's runs and link reads with no progress for `RESEARCH_STALE_MINUTES`. */
  failStale(ownerId: number): Promise<number> {
    const cutoff = new Date(Date.now() - RESEARCH_STALE_MINUTES * 60_000);
    return this.failBefore(cutoff, ownerId);
  }

  private async failBefore(cutoff: Date, ownerId?: number): Promise<number> {
    const owner = ownerId === undefined ? {} : { ownerId };
    const [runs] = await this.prisma.$transaction([
      this.prisma.research.updateMany({
        where: { ...owner, status: 'RUNNING', updatedAt: { lt: cutoff } },
        data: { status: 'FAILED', lastError: INTERRUPTED_RESEARCH },
      }),
      this.prisma.researchSource.updateMany({
        where: {
          status: 'PENDING',
          updatedAt: { lt: cutoff },
          ...(ownerId === undefined ? {} : { research: { ownerId } }),
        },
        data: { status: 'FAILED', error: INTERRUPTED_SOURCE },
      }),
    ]);
    return runs.count;
  }
}
