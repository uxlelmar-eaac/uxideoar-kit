import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type LoggerService,
} from '@nestjs/common';
import { getRequestId } from '../../../common/infrastructure/http/request-context';
import { AppendAuditLogUseCase } from '../application/append-audit-log.use-case';
import type { AuditEventInput } from '../domain/audit-event.input';

/**
 * API estable para el resto de módulos: registra eventos de forma asíncrona y
 * tolerante a fallos del sink.
 */
@Injectable()
export class StructuredAuditLogger {
  private readonly logger: LoggerService;

  constructor(
    private readonly appendAuditLog: AppendAuditLogUseCase,
    // El `Logger` se registra en `AuditModule`; el fallback mantiene la clase
    // instanciable en tests sin contenedor de DI.
    @Optional() @Inject(Logger) logger?: LoggerService,
  ) {
    this.logger = logger ?? new Logger(StructuredAuditLogger.name);
  }

  /**
   * Persiste en segundo plano. Un fallo del sink no rompe la petición HTTP,
   * pero SÍ se registra en el logger de la aplicación (antes iba a `console.error`,
   * que no llega al agregador de logs ni respeta el nivel configurado).
   */
  emit(input: AuditEventInput): void {
    const event = this.withCorrelation(input);

    void this.appendAuditLog.execute(event).catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(
        `No se pudo persistir el evento de auditoría "${event.action}": ${message}`,
        err instanceof Error ? err.stack : undefined,
        StructuredAuditLogger.name,
      );
    });
  }

  /** Variante que propaga el error al llamador (para flujos que exigen el rastro). */
  async emitAndWait(input: AuditEventInput): Promise<void> {
    await this.appendAuditLog.execute(this.withCorrelation(input));
  }

  /** Rellena el `correlationId` con el `x-request-id` de la petición en curso. */
  private withCorrelation(input: AuditEventInput): AuditEventInput {
    if (input.correlationId) return input;
    const requestId = getRequestId();
    return requestId ? { ...input, correlationId: requestId } : input;
  }
}
