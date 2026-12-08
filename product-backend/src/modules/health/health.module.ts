import { Module } from '@nestjs/common';
import { GetHealthStatusUseCase } from './application/get-health-status.use-case';
import { HealthRepository } from './infrastructure/health.repository';
import { RenderToolsProbe } from './infrastructure/render-tools.probe';
import { SidecarsProbe } from './infrastructure/sidecars.probe';
import { HealthController } from './presentation/health.controller';

/**
 * Health check real: el endpoint es público vía `@Public()` (no hay guard
 * propio) y devuelve 503 si la BD no responde.
 */
@Module({
  controllers: [HealthController],
  providers: [
    HealthRepository,
    GetHealthStatusUseCase,
    { provide: RenderToolsProbe, useFactory: () => new RenderToolsProbe() },
    { provide: SidecarsProbe, useFactory: () => new SidecarsProbe() },
  ],
})
export class HealthModule {}
