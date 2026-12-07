import { Inject, Injectable } from '@nestjs/common';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { KitError } from '../../../common/domain/kit-errors';

export interface ComposeContainerRow {
  readonly Name: string;
  readonly State: string;
  readonly Health?: string;
}

export interface StackRuntimeStatus {
  readonly containers: ComposeContainerRow[];
  readonly running: boolean;
}

/**
 * Lee el estado real del stack con `docker compose ps --format json` (JSON por
 * línea) y consulta la salud del backend del producto vía la reescritura
 * `/backend/health` de la UI (el navegador nunca ve el puerto interno).
 */
@Injectable()
export class StackStatusReader {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  async readComposeStatus(): Promise<StackRuntimeStatus> {
    const result = await this.docker.compose(['ps', '--format', 'json'], {
      timeoutMs: 20_000,
    });
    if (result.code !== 0) {
      throw KitError.execution(
        `No se pudo consultar el estado del stack: ${firstLine(result.stderr) || 'error de Docker'}`,
      );
    }
    const containers: ComposeContainerRow[] = [];
    for (const line of result.stdout.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const row = JSON.parse(trimmed) as Partial<ComposeContainerRow>;
        if (row.Name && row.State) {
          containers.push({
            Name: row.Name,
            State: row.State,
            Health: row.Health,
          });
        }
      } catch {
        // Línea no JSON (avisos de Docker): se ignora.
      }
    }
    return {
      containers,
      running: containers.some(
        row => row.State === 'running' && row.Name.includes('uxideoar-kit'),
      ),
    };
  }

  /** `GET http://127.0.0.1:<uiPort>/backend/health` con timeout corto. */
  async readProductBackendHealth(
    uiPort: number,
  ): Promise<Record<string, unknown> | null> {
    try {
      const response = await fetch(
        `http://127.0.0.1:${uiPort}/backend/health`,
        {
          signal: AbortSignal.timeout(5000),
        },
      );
      if (!response.ok) return null;
      return (await response.json()) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

const firstLine = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)[0] ?? '';
