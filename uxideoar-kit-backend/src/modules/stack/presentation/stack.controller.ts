import { Body, Controller, Get, Post, Query, Res, Sse } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Observable } from 'rxjs';
import {
  StackActionDto,
  StackStatusDto,
  StartStackDto,
} from '../contracts/stack.dto';
import { StackLifecycleUseCases } from '../application/stack-lifecycle.use-cases';
import {
  LogsStreamUseCase,
  type LogLine,
} from '../application/logs-stream.use-case';

/**
 * Ciclo de vida del stack del producto + stream de logs. Todas las rutas piden
 * `X-Kit-Token` (guard global); ninguna está marcada `@Public()`.
 */
@Controller()
@ApiTags('stack')
export class StackController {
  constructor(
    private readonly lifecycle: StackLifecycleUseCases,
    private readonly logs: LogsStreamUseCase,
  ) {}

  @Post('stack/start')
  @ApiOkResponse({ type: StackActionDto })
  start(@Body() body: StartStackDto): Promise<StackActionDto> {
    return this.lifecycle.start(body);
  }

  @Post('stack/stop')
  @ApiOkResponse({ type: StackActionDto })
  stop(): Promise<StackActionDto> {
    return this.lifecycle.stop();
  }

  @Post('stack/restart')
  @ApiOkResponse({ type: StackActionDto })
  restart(): Promise<StackActionDto> {
    return this.lifecycle.restart();
  }

  @Post('stack/update')
  @ApiOkResponse({ type: StackActionDto })
  update(): Promise<StackActionDto> {
    return this.lifecycle.update();
  }

  @Get('status')
  @ApiOkResponse({ type: StackStatusDto })
  status(): Promise<StackStatusDto> {
    return this.lifecycle.status();
  }

  /** SSE: `data: {"service","line","ts"}` por línea de `docker compose logs -f`. */
  @Get('logs/stream')
  stream(
    @Query('service') service: string | undefined,
    @Query('tail') tail: string | undefined,
    @Res() res: Response,
  ): void {
    this.logs.stream(res, service ?? 'all', Number(tail ?? '200'));
  }

  /** Alternativa SSE declarativa (misma fuente, para clientes EventSource). */
  @Sse('logs/sse')
  sse(
    @Query('service') service: string | undefined,
    @Query('tail') tail: string | undefined,
  ): Observable<{ data: LogLine }> {
    return this.logs.observable(service ?? 'all', Number(tail ?? '200'));
  }
}
