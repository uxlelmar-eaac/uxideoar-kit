import { Inject, Injectable, Optional } from '@nestjs/common';
import { buildHealthStatus } from '../domain/health-status';
import type { HealthResponseDto } from '../contracts/health.dto';
import { HealthRepository } from '../infrastructure/health.repository';
import { RenderToolsProbe } from '../infrastructure/render-tools.probe';
import { SidecarsProbe } from '../infrastructure/sidecars.probe';
import { sanitizeHealthDetail } from '../sanitization/health-params';

export type HealthCheckOutcome = {
  /** Código HTTP con el que la capa de presentación debe responder. */
  httpStatus: 200 | 503;
  body: HealthResponseDto;
};

@Injectable()
export class GetHealthStatusUseCase {
  constructor(
    private readonly healthRepository: HealthRepository,
    private readonly renderTools: RenderToolsProbe,
    @Optional() @Inject(SidecarsProbe) private readonly sidecars: SidecarsProbe | null = null,
  ) {}

  async execute(options?: { detail?: string }): Promise<HealthCheckOutcome> {
    const startedAt = Date.now();
    const [databaseUp, render, sidecars] = await Promise.all([
      this.healthRepository.pingDatabase(),
      this.renderTools.status(),
      this.sidecars?.status() ?? null,
    ]);
    const status = buildHealthStatus(databaseUp);
    const detail = options?.detail
      ? sanitizeHealthDetail(options.detail)
      : undefined;

    return {
      httpStatus: status.httpStatus,
      body: {
        status: status.status,
        database: status.databaseUp,
        render,
        ...(sidecars ? { sidecars } : {}),
        checkedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        ...(detail ? { detail } : {}),
      },
    };
  }
}
