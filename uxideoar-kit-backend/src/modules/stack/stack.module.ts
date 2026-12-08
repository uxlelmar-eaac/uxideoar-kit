import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { StackLifecycleUseCases } from './application/stack-lifecycle.use-cases';
import { LogsStreamUseCase } from './application/logs-stream.use-case';
import { StackStatusReader } from './infrastructure/stack-status.reader';
import { StackController } from './presentation/stack.controller';

/**
 * Ciclo de vida del stack del producto y stream de logs. El adaptador Docker
 * llega del módulo global de infraestructura (token DOCKER_CLI_PORT).
 * `ConfigModule` aporta `EnsureKitEnvUseCase` antes de cada arranque.
 */
@Module({
  imports: [ConfigModule],
  controllers: [StackController],
  providers: [StackLifecycleUseCases, LogsStreamUseCase, StackStatusReader],
  exports: [StackStatusReader],
})
export class StackModule {}
