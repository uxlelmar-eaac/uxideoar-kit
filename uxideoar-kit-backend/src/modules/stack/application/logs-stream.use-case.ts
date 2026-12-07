import { Inject, Injectable, Logger } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import type { Response } from 'express';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { sanitizeLogService } from './log-service.filter';

export interface LogLine {
  readonly service: string;
  readonly line: string;
  readonly ts: number;
}

/**
 * Stream de logs del stack: `docker compose logs -f --tail <n> [servicios]`.
 * Cada línea de salida se clasifica por servicio (`uxideoar-kit-<servicio>`)
 * y se emite como SSE. Al desconectar el cliente, el subproceso muere
 * (`AbortSignal` -> SIGTERM), sin dejar `docker compose logs` huérfanos.
 */
@Injectable()
export class LogsStreamUseCase {
  private readonly logger = new Logger('LogsStream');

  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  /** Respuesta SSE cruda (control del formato y del ciclo de vida). */
  stream(res: Response, service: string, tail: number): void {
    const controller = new AbortController();
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (line: LogLine): void => {
      res.write(`data: ${JSON.stringify(line)}\n\n`);
    };

    const follow = this.follow(service, tail, controller, send);

    res.on('close', () => {
      controller.abort();
      void follow;
      res.end();
    });
  }

  /** Fuente RxJS equivalente (para `@Sse`). */
  observable(service: string, tail: number): Observable<{ data: LogLine }> {
    const subject = new Subject<{ data: LogLine }>();
    const controller = new AbortController();
    const follow = this.follow(service, tail, controller, line =>
      subject.next({ data: line }),
    );
    void follow.catch(() => undefined);
    return new Observable(subscriber => {
      const subscription = subject.subscribe(subscriber);
      return () => {
        subscription.unsubscribe();
        controller.abort();
      };
    });
  }

  private async follow(
    service: string,
    tail: number,
    controller: AbortController,
    send: (line: LogLine) => void,
  ): Promise<void> {
    const services = sanitizeLogService(service);
    const follow = await this.docker.composeFollow(
      ['logs', '-f', '--tail', String(clampTail(tail)), ...services],
      {
        signal: controller.signal,
        onStdoutLine: line => send(classify(line)),
        onStderrLine: line => send(classify(line)),
      },
    );
    const result = await follow.done;
    if (
      result.code !== 0 &&
      result.code !== 137 &&
      !controller.signal.aborted
    ) {
      this.logger.warn(`docker compose logs terminó con código ${result.code}`);
      send({
        service: 'kit',
        line: 'El stream de logs se cerró. Vuelve a conectar desde el panel.',
        ts: Date.now(),
      });
    }
  }
}

const clampTail = (tail: number): number =>
  Number.isFinite(tail) ? Math.min(Math.max(tail, 0), 2000) : 200;

/** Clasifica una línea cruda de `compose logs` en `{service, line}`. */
export const classify = (rawLine: string): LogLine => {
  const match = rawLine.match(/^([\w.-]+)\s*\|\s?(.*)$/);
  if (match) {
    const container = match[1] ?? '';
    const service = container.replace(/^uxideoar-kit-/, '');
    return { service, line: match[2] ?? '', ts: Date.now() };
  }
  return { service: 'kit', line: rawLine, ts: Date.now() };
};
