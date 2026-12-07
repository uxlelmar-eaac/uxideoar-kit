import { Inject, Injectable } from '@nestjs/common';
import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { readKitEnvRecord } from '../../../common/config/kit-config.store';
import { backupDirOf } from './backup.use-cases';
import { KitError } from '../../../common/domain/kit-errors';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { acquireOperationLock } from '../../../common/infrastructure/process-lock.adapter';
import { isValidBackupId, verifyChecksums } from '../domain/backup-files';

/**
 * Restauración (portado de `ops/restore.sh`), en este orden estricto:
 * 1. Valida el formato del id (anti path-traversal).
 * 2. Verifica `SHA256SUMS` ANTES de tocar nada; si falla, aborta sin cambios.
 * 3. Detiene backend, worker y frontend; `db` sigue en marcha.
 * 4. `pg_restore --clean --if-exists` vía stdin.
 * 5. Vacía `/data/<carpeta>` y descomprime cada `*.tar.gz` presente.
 * 6. Vuelve a levantar el stack.
 */

const RESTORED_FOLDERS = [
  'assets',
  'studio',
  'avatars',
  'agents',
  'render',
] as const;
const COMPOSE_NETWORK = 'uxideoar-kit-net';

@Injectable()
export class RestoreBackupUseCase {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  async execute(
    id: string,
  ): Promise<{ restoredId: string; restoredAt: string }> {
    if (!isValidBackupId(id)) {
      throw KitError.execution('Identificador de respaldo inválido.');
    }
    const lock = await acquireOperationLock('restore');
    try {
      const dir = backupDirOf(id);
      const verification = await verifyChecksums(dir);
      if (!verification.ok) {
        throw KitError.execution(
          `El respaldo no pasó la verificación SHA-256: ${verification.problems.join(' · ')}`,
        );
      }
      const databaseUrl = await requireDatabaseUrl();

      const stop = await this.docker.compose(
        ['stop', 'backend', 'worker', 'frontend'],
        { timeoutMs: 180_000 },
      );
      if (stop.code !== 0) {
        throw KitError.execution(
          `No se pudo detener la aplicación antes de restaurar: ${tail(stop.stderr)}`,
        );
      }
      try {
        await this.restoreDatabase(dir, databaseUrl);
        await this.restoreFolders(dir);
      } catch (error) {
        // Re-arranca aunque la restauración haya fallado a medias: la
        // instalación debe quedar operativa (con los datos como estén).
        await this.startStack();
        throw error;
      }
      await this.startStack();
      return { restoredId: id, restoredAt: new Date().toISOString() };
    } finally {
      await lock.release();
    }
  }

  private async restoreDatabase(
    dir: string,
    databaseUrl: string,
  ): Promise<void> {
    const urlWithoutQuery = databaseUrl.replace(/\?.*$/, '');
    // El dump se monta como archivo (no por stdin): pg_restore necesita hacer
    // seek en el formato custom y desde un pipe muere con «end of file».
    const result = await this.docker.run(
      [
        'run',
        '--rm',
        '--network',
        COMPOSE_NETWORK,
        '-e',
        `PG_URL=${urlWithoutQuery}`,
        '-v',
        `${dir}:/backup:ro`,
        'postgres:17-bookworm',
        'sh',
        '-c',
        'pg_restore --clean --if-exists --no-owner --no-privileges --dbname="$PG_URL" /backup/database.dump',
      ],
      { timeoutMs: 600_000 },
    );
    if (result.code !== 0) {
      throw KitError.execution(`pg_restore falló: ${tail(result.stderr)}`);
    }
  }

  private async restoreFolders(dir: string): Promise<void> {
    const backendContainer = await this.backendContainer();
    for (const folder of RESTORED_FOLDERS) {
      // /data/<carpeta> es punto de montaje: se vacía un nivel abajo.
      const archive = join(dir, `${folder}.tar.gz`);
      if (!(await filePresent(archive))) continue;
      const clean = await this.docker.run(
        [
          'run',
          '--rm',
          '--volumes-from',
          backendContainer,
          'postgres:17-bookworm',
          'sh',
          '-c',
          `find /data/${folder} -mindepth 1 -delete`,
        ],
        { timeoutMs: 120_000 },
      );
      if (clean.code !== 0) {
        throw KitError.execution(
          `No se pudo vaciar /data/${folder}: ${tail(clean.stderr)}`,
        );
      }
      const extract = await this.docker.run(
        [
          'run',
          '--rm',
          '--volumes-from',
          backendContainer,
          '-v',
          `${dir}:/backup`,
          'postgres:17-bookworm',
          'tar',
          '-xzf',
          `/backup/${folder}.tar.gz`,
          '-C',
          '/data',
        ],
        { timeoutMs: 600_000 },
      );
      if (extract.code !== 0) {
        throw KitError.execution(
          `No se pudo restaurar ${folder}.tar.gz: ${tail(extract.stderr)}`,
        );
      }
    }
  }

  private async backendContainer(): Promise<string> {
    const ps = await this.docker.compose(['ps', '-a', '--format', 'json'], {
      timeoutMs: 20_000,
    });
    const name = ps.stdout
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.startsWith('{'))
      .map(line => {
        try {
          return (JSON.parse(line) as { Name?: string }).Name ?? '';
        } catch {
          return '';
        }
      })
      .find(candidate => candidate.includes('uxideoar-kit-backend'));
    if (!name) {
      throw KitError.execution(
        'No existe el contenedor del backend; inicia el stack al menos una vez antes de restaurar.',
      );
    }
    return name;
  }

  private async startStack(): Promise<void> {
    const up = await this.docker.compose(['up', '-d'], { timeoutMs: 600_000 });
    if (up.code !== 0) {
      throw KitError.execution(
        `El stack no volvió a arrancar tras la restauración: ${tail(up.stderr)}`,
      );
    }
  }
}

const filePresent = async (target: string): Promise<boolean> => {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
};

async function requireDatabaseUrl(): Promise<string> {
  const env = await readKitEnvRecord();
  const url = env?.DATABASE_URL;
  if (!url) {
    throw KitError.execution(
      'No hay DATABASE_URL en el .env del Kit; no se puede restaurar la base de datos.',
    );
  }
  return url;
}

const tail = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' · ')
    .slice(0, 300);
