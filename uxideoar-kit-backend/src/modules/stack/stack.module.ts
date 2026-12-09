import { Module } from '@nestjs/common';
import { CloudSyncModule } from '../cloud-sync/cloud-sync.module';
import { ConfigModule } from '../config/config.module';
import { StackLifecycleUseCases } from './application/stack-lifecycle.use-cases';
import { LogsStreamUseCase } from './application/logs-stream.use-case';
import { StackStatusReader } from './infrastructure/stack-status.reader';
import { StackController } from './presentation/stack.controller';

@Module({
  imports: [ConfigModule, CloudSyncModule],
  controllers: [StackController],
  providers: [StackLifecycleUseCases, LogsStreamUseCase, StackStatusReader],
  exports: [StackStatusReader],
})
export class StackModule {}
