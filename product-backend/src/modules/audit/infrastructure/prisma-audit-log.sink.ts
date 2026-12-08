import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { AuditEventInput } from '../domain/audit-event.input';
import type { AuditLogSinkPort } from '../domain/ports/audit-log-sink.port';

@Injectable()
export class PrismaAuditLogSink implements AuditLogSinkPort {
  constructor(private readonly prisma: PrismaService) {}

  async append(event: AuditEventInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        level: event.level,
        action: event.action,
        message: event.message ?? null,
        result: event.result,
        actorUserId: event.actorUserId ?? null,
        actorEmail: event.actorEmail ?? null,
        correlationId: event.correlationId ?? null,
        ip: event.ip ?? null,
        userAgent: event.userAgent ?? null,
        module: event.module ?? null,
        context:
          event.context === undefined
            ? undefined
            : (event.context as Prisma.InputJsonValue),
        errorCode: event.errorCode ?? null,
        errorStack: event.errorStack ?? null,
        durationMs: event.durationMs ?? null,
      },
    });
  }
}
