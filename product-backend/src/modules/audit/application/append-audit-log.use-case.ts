import { Inject, Injectable } from '@nestjs/common';
import type { AuditEventInput } from '../domain/audit-event.input';
import {
  AUDIT_LOG_SINK,
  type AuditLogSinkPort,
} from '../domain/ports/audit-log-sink.port';
import { sanitizeAuditContext } from '../domain/sanitize-audit-context';

@Injectable()
export class AppendAuditLogUseCase {
  constructor(
    @Inject(AUDIT_LOG_SINK) private readonly sink: AuditLogSinkPort,
  ) {}

  async execute(input: AuditEventInput): Promise<void> {
    const context = sanitizeAuditContext(input.context);
    await this.sink.append({
      ...input,
      context,
    });
  }
}
