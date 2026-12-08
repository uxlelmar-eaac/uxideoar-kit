import { Injectable, LoggerService } from '@nestjs/common';
import type { Logger } from 'winston';
import { getRequestId } from '../http/request-context';
import { createApplicationWinstonLogger } from './winston-logger.factory';

/**
 * Adaptador de winston a la interfaz `LoggerService` de NestJS.
 *
 * IMPORTANTE: este servicio NO parchea `console`. Reemplazar `console.log/error/warn`
 * globalmente hacía que cualquier `console.*` de la app o de una dependencia
 * cambiara de formato, destino y firma, con efectos imposibles de rastrear
 * (pérdida de argumentos, recursión si winston fallaba, y logs de librerías
 * de terceros mutados). Si quieres que algo se registre, usa este logger.
 *
 * Nest invoca los métodos con la firma `(message, ...optionalParams)`, donde el
 * último parámetro suele ser el `context` (nombre de la clase) y, en `error`,
 * el penúltimo es el stack trace.
 */
@Injectable()
export class LoggerWinstonService implements LoggerService {
  private logger: Logger;

  constructor() {
    this.logger = createApplicationWinstonLogger();
  }

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('info', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('verbose', message, optionalParams);
  }

  /** Nest 10+ añade `fatal`; se mapea al nivel más alto disponible en winston. */
  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  /** Recrea el logger (p. ej. tras cambiar `LOG_LEVEL` en caliente en tests). */
  initialize(): void {
    this.logger = createApplicationWinstonLogger();
  }

  // -------------------------------------------------------------------------

  private write(
    level: 'error' | 'warn' | 'info' | 'debug' | 'verbose',
    message: unknown,
    optionalParams: unknown[],
  ): void {
    const { context, stack, extra } = this.splitOptionalParams(optionalParams);
    const requestId = getRequestId();

    const meta: Record<string, unknown> = {};
    if (context) meta.context = context;
    if (requestId) meta.requestId = requestId;
    if (extra.length) meta.params = extra;

    if (message instanceof Error) {
      this.logger.log(level, message.message, {
        ...meta,
        stack: stack ?? message.stack,
      });
      return;
    }

    if (stack) meta.stack = stack;

    this.logger.log(level, this.formatMessage(message), meta);
  }

  /**
   * Nest llama a `error(message, stack, context)` y a `log(message, context)`.
   * Se detecta el `context` como último string y el `stack` como string
   * multilínea previo; el resto se conserva en `params`.
   */
  private splitOptionalParams(params: unknown[]): {
    context?: string;
    stack?: string;
    extra: unknown[];
  } {
    const rest = [...params];
    let context: string | undefined;
    let stack: string | undefined;

    if (rest.length && typeof rest[rest.length - 1] === 'string') {
      const last = rest[rest.length - 1] as string;
      if (!last.includes('\n')) {
        context = last;
        rest.pop();
      }
    }

    if (rest.length && typeof rest[rest.length - 1] === 'string') {
      const last = rest[rest.length - 1] as string;
      if (last.includes('\n') || last.startsWith('Error')) {
        stack = last;
        rest.pop();
      }
    }

    return { context, stack, extra: rest };
  }

  private formatMessage(message: unknown): string {
    if (message === null) return 'null';
    if (message === undefined) return 'undefined';
    if (typeof message === 'string') return message;
    if (typeof message === 'number' || typeof message === 'boolean') {
      return String(message);
    }
    if (typeof message === 'bigint') return message.toString();
    if (typeof message === 'symbol') return message.toString();
    if (typeof message === 'function') return '[Function]';
    try {
      return JSON.stringify(message);
    } catch {
      return '[Unserializable]';
    }
  }
}
