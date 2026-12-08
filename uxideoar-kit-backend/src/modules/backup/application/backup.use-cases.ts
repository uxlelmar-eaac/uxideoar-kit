import { Inject, Injectable } from '@nestjs/common';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { readKitEnvRecord } from '../../../common/config/kit-config.store';
import { kitBackupsDir } from '../../../common/config/kit-paths';
import { KitError } from '../../../common/domain/kit-errors';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { acquireOperationLock } from '../../../common/infrastructure/process-lock.adapter';
import {
  formatBackupId,
  isValidBackupId,
  listBackupFiles,
  verifyChecksums,
  writeChecksums,
} from '../domain/backup-files';

/**
 * Respaldo completo en TypeScript (portado de `ops/backup.sh`):
 * 1. `pg_dump --format=custom` directo a `database.dump` (stdout a archivo).
 * 2. `tar -czf` de `media` (assets/avatars/renders/studio) y `agents`
 *    vía un contenedor efímero con `--volumes-from <backendContainer>`.
 * 3. SHA-256 de todo + `metadata.json`.
 * El `.env` (con `AI_SECRET_KEY`) NUNCA entra al respaldo: se respalda aparte.
 */

const COMPOSE_NETWORK = 'uxideoar-kit-net';

export interface BackupSummary {
  readonly id: string;
  readonly createdAt: string;
  readonly sizeBytes: number;
  readonly hasChecksums: boolean;
  readonly includeRenders: boolean;
}

@Injectable()
export class BackupUseCases {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  async create(includeRenders = false): Promise<BackupSummary> {
    const lock = await acquireOperationLock('backup');
    try {
      const id = formatBackupId();
      const dir = join(kitBackupsDir(), id);
      await mkdir(dir, { recursive: true, mode: 0o700 });

      const backendContainer = await this.requireBackendContainer();
      const databaseUrl = await this.requireDatabaseUrl();

      await this.dumpDatabase(dir, databaseUrl);
      const files: string[] = ['database.dump'];
      await this.archiveFolder(dir, backendContainer, 'media', {
        excludeRenders: !includeRenders,
      });
      files.push('media.tar.gz');
      await this.archiveFolder(dir, backendContainer, 'agents');
      files.push('agents.tar.gz');

      await writeChecksums(dir, files);
      await writeFile(
        join(dir, 'metadata.json'),
        `${JSON.stringify(
          {
            createdAt: new Date().toISOString(),
            kitVersion: process.env.KIT_VERSION ?? '0.1.0',
            includeRenders,
            files,
          },
          null,
          2,
        )}\n`,
        'utf8',
      );
      return await this.describe(id);
    } finally {
      await lock.release();
    }
  }

  async list(): Promise<BackupSummary[]> {
    const summaries: BackupSummary[] = [];
    let entries: string[] = [];
    try {
      entries = await readdir(kitBackupsDir());
    } catch {
      return summaries;
    }
    for (const id of entries.filter(isValidBackupId).sort().reverse()) {
      summaries.push(await this.describe(id));
    }
    return summaries;
  }

  async describe(id: string): Promise<BackupSummary> {
    const dir = backupDirOf(id);
    let sizeBytes = 0;
    for (const file of await listBackupFiles(dir)) {
      sizeBytes += await stat(join(dir, file))
        .then(info => info.size)
        .catch(() => 0);
    }
    const check = await verifyChecksums(dir).catch(() => ({ ok: false }));
    const metadata = await readMetadata(dir);
    return {
      id,
      createdAt: metadata?.createdAt ?? createdAtFromId(id),
      sizeBytes,
      hasChecksums: check.ok,
      includeRenders: metadata?.includeRenders ?? false,
    };
  }

  private async dumpDatabase(dir: string, databaseUrl: string): Promise<void> {
    const urlWithoutQuery = databaseUrl.replace(/\?.*$/, '');
    const result = await this.docker.run(
      [
        'run',
        '--rm',
        '--network',
        COMPOSE_NETWORK,
        '-e',
        `PG_URL=${urlWithoutQuery}`,
        'postgres:17-bookworm',
        'sh',
        '-c',
        'pg_dump --format=custom --no-owner --no-privileges "$PG_URL"',
      ],
      { timeoutMs: 600_000 },
    );
    if (result.code !== 0 || result.stdoutBytes.length === 0) {
      throw KitError.execution(
        `pg_dump falló: ${lastLines(result.stderr) || 'sin salida del contenedor'}`,
      );
    }
    // Bytes crudos: el formato custom de pg_dump es binario y un decode UTF-8
    // lo corrompería (el SHA-256 seguiría cuadrando consigo mismo).
    await writeFile(join(dir, 'database.dump'), result.stdoutBytes);
  }

  private async archiveFolder(
    dir: string,
    backendContainer: string,
    folder: string,
    options: { excludeRenders?: boolean } = {},
  ): Promise<void> {
    const tarArgs = [
      'tar',
      '-czf',
      `/backup/${folder}.tar.gz`,
      '-C',
      '/data',
      ...(options.excludeRenders ? ['--exclude=media/renders'] : []),
      folder,
    ];
    const result = await this.docker.run(
      [
        'run',
        '--rm',
        '--volumes-from',
        backendContainer,
        '-v',
        `${dir}:/backup`,
        'postgres:17-bookworm',
        ...tarArgs,
      ],
      { timeoutMs: 600_000 },
    );
    if (result.code !== 0) {
      throw KitError.execution(
        `No se pudo respaldar la carpeta ${folder}: ${lastLines(result.stderr)}`,
      );
    }
  }

  private async requireBackendContainer(): Promise<string> {
    const ps = await this.docker.compose(['ps', '--format', 'json'], {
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
        'El contenedor del backend no está en marcha. Inicia el stack antes de crear un respaldo.',
      );
    }
    return name;
  }

  private async requireDatabaseUrl(): Promise<string> {
    const env = await readKitEnvRecord();
    const url = env?.DATABASE_URL;
    if (!url) {
      throw KitError.execution(
        'No hay DATABASE_URL en el .env del Kit; no se puede respaldar la base de datos.',
      );
    }
    return url;
  }
}

export const backupDirOf = (id: string): string => join(kitBackupsDir(), id);

const createdAtFromId = (id: string): string =>
  `${id.slice(0, 4)}-${id.slice(4, 6)}-${id.slice(6, 8)}T${id.slice(9, 11)}:${id.slice(11, 13)}:${id.slice(13, 15)}Z`;

const lastLines = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' · ')
    .slice(0, 300);

async function readMetadata(
  dir: string,
): Promise<{ createdAt?: string; includeRenders?: boolean } | null> {
  try {
    const text = await readFile(join(dir, 'metadata.json'), 'utf8');
    return JSON.parse(text) as { createdAt?: string; includeRenders?: boolean };
  } catch {
    return null;
  }
}
