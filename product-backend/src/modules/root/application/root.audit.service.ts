import { Injectable } from '@nestjs/common';
import { StructuredAuditLogger } from '../../audit/infrastructure/structured-audit-logger.service';

/** Identidad del ROOT que ejecuta la acción; se propaga al rastro de auditoría. */
export interface RootActor {
  id?: number;
  email?: string;
  ip?: string;
}

export interface RootAuditEvent {
  action: string;
  level: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  message: string;
  context?: Record<string, unknown>;
}

export interface RootDeniedEvent {
  action: string;
  message: string;
  context?: Record<string, unknown>;
}

const ROOT_MODULE = 'root';

/**
 * Emisión de auditoría del panel ROOT.
 *
 * Extraído de `root.service.ts` (R-19): los tres helpers privados (`audit`,
 * `auditAndWait`, `auditDenied`) se comparten ahora entre los casos de uso sin
 * heredar de una clase base ni duplicar el cableado del logger.
 */
@Injectable()
export class RootAuditService {
  constructor(private readonly auditLogger: StructuredAuditLogger) {}

  audit(actor: RootActor | undefined, event: RootAuditEvent): void {
    this.auditLogger.emit({
      level: event.level,
      action: event.action,
      result: 'SUCCESS',
      message: event.message,
      actorUserId: actor?.id,
      actorEmail: actor?.email,
      ip: actor?.ip,
      module: ROOT_MODULE,
      context: event.context,
    });
  }

  async auditAndWait(
    actor: RootActor | undefined,
    event: RootAuditEvent,
  ): Promise<void> {
    await this.auditLogger.emitAndWait({
      level: event.level,
      action: event.action,
      result: 'SUCCESS',
      message: event.message,
      actorUserId: actor?.id,
      actorEmail: actor?.email,
      ip: actor?.ip,
      module: ROOT_MODULE,
      context: event.context,
    });
  }

  /** Intento bloqueado por política: se audita como FAILURE de nivel CRITICAL. */
  auditDenied(actor: RootActor | undefined, event: RootDeniedEvent): void {
    this.auditLogger.emit({
      level: 'CRITICAL',
      action: event.action,
      result: 'FAILURE',
      message: event.message,
      actorUserId: actor?.id,
      actorEmail: actor?.email,
      ip: actor?.ip,
      module: ROOT_MODULE,
      context: event.context,
    });
  }
}
