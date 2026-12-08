import { Logger, Module, forwardRef } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AppendAuditLogUseCase } from './application/append-audit-log.use-case';
import { ListAuditLogsUseCase } from './application/list-audit-logs.use-case';
import { PurgeAuditLogsUseCase } from './application/purge-audit-logs.use-case';
import { AUDIT_LOG_SINK } from './domain/ports/audit-log-sink.port';
import { PrismaAuditLogSink } from './infrastructure/prisma-audit-log.sink';
import { StructuredAuditLogger } from './infrastructure/structured-audit-logger.service';
import { AuditLogsController } from './presentation/audit-logs.controller';

@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [AuditLogsController],
  providers: [
    { provide: AUDIT_LOG_SINK, useClass: PrismaAuditLogSink },
    PrismaAuditLogSink,
    AppendAuditLogUseCase,
    ListAuditLogsUseCase,
    PurgeAuditLogsUseCase,
    StructuredAuditLogger,
    // Logger inyectable para `StructuredAuditLogger` (sustituye a `console.error`).
    Logger,
  ],
  exports: [StructuredAuditLogger, AppendAuditLogUseCase, AUDIT_LOG_SINK],
})
export class AuditModule {}
