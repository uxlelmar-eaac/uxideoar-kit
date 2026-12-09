import { Inject, Injectable } from '@nestjs/common';
import { readKitEnvRecord } from '../../../common/config/kit-config.store';
import { KitError } from '../../../common/domain/kit-errors';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { acquireOperationLock } from '../../../common/infrastructure/process-lock.adapter';
import { StackStatusReader } from '../../stack/infrastructure/stack-status.reader';
import { buildResetSql } from '../domain/reset-sql';

/**
 * `reset-data` seguro: borra datos de usuario del producto SIN tocar
 * migraciones (`_prisma_migrations`) ni los estilos de subtítulos de sistema,
 * y conservando (por defecto) el usuario ROOT. La app se detiene, se ejecuta
 * el SQL transaccional vía `psql`, se vacía el contenido de los volúmenes de
 * datos y el stack vuelve a arrancar con sus migraciones intactas.
 */

const DATA_FOLDERS = ['media', 'agents'] as const;
const START_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 3000;

@Injectable()
export class ResetDataUseCase {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
    private readonly statusReader: StackStatusReader,
  ) {}

  async execute(keepRootUser: boolean): Promise<{
    resetAt: string;
    keptRootUser: boolean;
  }> {
    const lock = await acquireOperationLock('reset-data');
    try {
      const env = await readKitEnvRecord();
      const postgresUser = env?.POSTGRES_USER ?? 'uxideoar';
      const postgresDb = env?.POSTGRES_DB ?? 'uxideoar';
      const uiPort = Number(
        env?.KIT_FRONTEND_INTERNAL_PORT ??
          process.env.KIT_FRONTEND_INTERNAL_PORT ??
          '3082',
      );

      const stop = await this.docker.compose(
        ['stop', 'backend', 'worker', 'frontend'],
        {
          timeoutMs: 180_000,
        },
      );
      if (stop.code !== 0) {
        throw KitError.execution(
          `No se pudo detener la app: ${tail(stop.stderr)}`,
        );
      }

      const sql = buildResetSql(keepRootUser);
      const exec = await this.docker.run(
        [
          'exec',
          '-i',
          'uxideoar-kit-db',
          'psql',
          '-v',
          'ON_ERROR_STOP=1',
          '-U',
          postgresUser,
          '-d',
          postgresDb,
        ],
        { timeoutMs: 120_000, stdin: Buffer.from(sql, 'utf8') },
      );
      if (exec.code !== 0) {
        throw KitError.execution(
          `El SQL de limpieza falló (no se cambió nada, la transacción se canceló): ${tail(exec.stderr)}`,
        );
      }

      await this.clearDataFolders();
      await this.startAndWaitHealthy(uiPort);
      return {
        resetAt: new Date().toISOString(),
        keptRootUser: keepRootUser,
      };
    } finally {
      await lock.release();
    }
  }

  /**
   * Vacía el CONTENIDO de los volúmenes de datos (no los borra). Cada
   * `/data/<carpeta>` es un punto de montaje: `rm -rf` sobre la carpeta
   * fallaría con «Device or resource busy», así que se borra un nivel abajo.
   */
  private async clearDataFolders(): Promise<void> {
    const rmScript = DATA_FOLDERS.map(
      folder => `find /data/${folder} -mindepth 1 -delete`,
    ).join(' && ');
    const clean = await this.docker.run(
      [
        'run',
        '--rm',
        '--volumes-from',
        'uxideoar-kit-backend',
        'postgres:17-bookworm',
        'sh',
        '-c',
        rmScript,
      ],
      { timeoutMs: 300_000 },
    );
    if (clean.code !== 0) {
      throw KitError.execution(
        `No se pudo limpiar el contenido de /data: ${tail(clean.stderr)}`,
      );
    }
  }

  /** `up -d` + espera `GET /health` -> 200 (migraciones intactas, seed idempotente). */
  private async startAndWaitHealthy(uiPort: number): Promise<void> {
    const up = await this.docker.compose(['up', '-d'], { timeoutMs: 600_000 });
    if (up.code !== 0) {
      throw KitError.execution(
        `El stack no volvió a arrancar tras el reset: ${tail(up.stderr)}`,
      );
    }
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const health = await this.statusReader.readProductBackendHealth(uiPort);
      if (health) return;
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw KitError.execution(
      'El backend no respondió con salud OK en 180 s tras el reset. Revisa los logs en el panel.',
    );
  }
}

const tail = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' · ')
    .slice(0, 300);
