import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/infrastructure/database/prisma.service';
import { RunRootSeedUseCase } from './application/run-root-seed.use-case';
import { RootSeedRepository } from './infrastructure/root-seed.repository';

/**
 * Módulo del seed obligatorio del usuario ROOT.
 *
 * `PrismaModule` es `@Global()`, por lo que `PrismaService` se inyecta sin
 * declarar `imports`. `PrismaService` extiende `PrismaClient`, así que sirve
 * directamente como dependencia del repositorio del seed.
 *
 * Consumo recomendado desde `main.ts` (una vez creada la app, reutilizando el
 * pool de conexiones de Nest en lugar de abrir un `PrismaClient` aparte):
 *
 * ```ts
 * const app = await NestFactory.create(AppModule, { ... });
 * await app.get(RunRootSeedUseCase).execute();
 * ```
 *
 * Para ello `AppModule` debe declarar `SeedsModule` en sus `imports`.
 */
@Module({
  providers: [
    {
      provide: RootSeedRepository,
      useFactory: (prisma: PrismaService) => new RootSeedRepository(prisma),
      inject: [PrismaService],
    },
    RunRootSeedUseCase,
  ],
  exports: [RunRootSeedUseCase],
})
export class SeedsModule {}
