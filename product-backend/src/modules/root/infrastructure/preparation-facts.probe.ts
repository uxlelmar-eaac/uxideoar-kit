import { Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  SidecarJobClient,
  sidecarEndpointFromEnv,
} from '../../../common/infrastructure/sidecar/sidecar-job.client';
import {
  PREPARATION_ENV_VARS,
  PREPARATION_SIDECAR_VARS,
  PREPARATION_STORAGE_DIRS,
  PREPARATION_TOOLS,
  type PreparationFacts,
  type PreparationStorageDir,
  type PreparationTool,
} from '../domain/preparation-checks';

const TOOL_TIMEOUT_MS = 3000;
const DATABASE_TIMEOUT_MS = 2000;
const DEFAULT_FONT_FILE =
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';

/** Same fallbacks the render, assets and studio services use (bajo STORAGE_LOCAL_DIR). */
const STORAGE_DIR_DEFAULTS: Record<PreparationStorageDir, string[]> = {
  RENDER_WORKSPACE_DIR: ['var', 'media', 'renders'],
  ASSETS_DIR: ['var', 'media', 'assets'],
  STUDIO_STORAGE_DIR: ['var', 'media', 'studio'],
  AVATARS_STORAGE_DIR: ['var', 'media', 'avatars'],
};

export const isPreparationStorageDir = (
  name: string,
): name is PreparationStorageDir =>
  (PREPARATION_STORAGE_DIRS as readonly string[]).includes(name);

/** Where a storage folder lives on this server: its env var or the default. */
export const resolveStorageDir = (name: PreparationStorageDir): string =>
  process.env[name] ?? join(process.cwd(), ...STORAGE_DIR_DEFAULTS[name]);

const toolCommand = (tool: PreparationTool): [string, string[]] => {
  switch (tool) {
    case 'edgeTts':
      return [
        process.env.RENDER_TTS_BIN ?? '.venv-voz/bin/edge-tts',
        ['--help'],
      ];
    case 'openssl':
      return ['openssl', ['version']];
    case 'unzip':
      return ['unzip', ['-v']];
    case 'python3':
      return ['python3', ['--version']];
    default:
      return [tool, ['-version']];
  }
};

const runsOk = (command: string, args: string[]): Promise<boolean> =>
  new Promise(done => {
    execFile(command, args, { timeout: TOOL_TIMEOUT_MS }, error =>
      done(!error),
    );
  });

const isPresent = (value: string | undefined): boolean =>
  (value ?? '').trim().length > 0;

async function canAccess(path: string, mode: number): Promise<boolean> {
  try {
    await access(path, mode);
    return true;
  } catch {
    return false;
  }
}

/** A folder that does not exist yet is fine if its nearest parent is writable. */
async function isWritableDir(path: string): Promise<boolean> {
  let current = resolve(path);
  for (;;) {
    if (await canAccess(current, constants.F_OK)) {
      return canAccess(current, constants.W_OK);
    }
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

/** Reads what the server has, without ever returning a secret value. */
@Injectable()
export class PreparationFactsProbe {
  constructor(private readonly prisma: PrismaService) {}

  async collect(): Promise<PreparationFacts> {
    const [
      tools,
      fontFilePresent,
      database,
      localNames,
      writableDirs,
      sidecarsUnreachable,
    ] = await Promise.all([
      this.tools(),
      canAccess(
        process.env.RENDER_FONT_FILE ?? DEFAULT_FONT_FILE,
        constants.R_OK,
      ),
      this.appliedMigrationNames(),
      this.localMigrationNames(),
      this.writableDirs(),
      this.unreachableSidecars(),
    ]);
    const applied = database.names;
    const envVarsSet: Record<string, boolean> = {};
    for (const name of [
      ...Object.keys(PREPARATION_ENV_VARS),
      ...PREPARATION_SIDECAR_VARS,
    ]) {
      envVarsSet[name] = isPresent(process.env[name]);
    }
    return {
      nodeEnv: process.env.NODE_ENV ?? 'development',
      nodeVersion: process.version,
      tools,
      fontFilePresent,
      databaseReachable: database.reachable,
      appliedMigrations: applied ? applied.size : null,
      pendingMigrations: applied
        ? localNames.filter(name => !applied.has(name)).length
        : null,
      localMigrations: localNames.length,
      envVarsSet,
      writableDirs,
      sidecarsUnreachable,
    };
  }

  /** Engines whose URL is set and switched on but whose `/health` does not answer. */
  private async unreachableSidecars(): Promise<string[]> {
    const jobs = new SidecarJobClient();
    const results = await Promise.all(
      PREPARATION_SIDECAR_VARS.map(async (name): Promise<string | null> => {
        const endpoint = sidecarEndpointFromEnv(
          name,
          name.replace(/_URL$/, '_TOKEN'),
        );
        if (!endpoint) return null;
        return (await jobs.health(endpoint)).ok ? null : name;
      }),
    );
    return results.filter((name): name is string => name !== null);
  }

  private async tools(): Promise<Record<PreparationTool, boolean>> {
    const results = await Promise.all(
      PREPARATION_TOOLS.map(tool => runsOk(...toolCommand(tool))),
    );
    return Object.fromEntries(
      PREPARATION_TOOLS.map((tool, index) => [tool, results[index]]),
    ) as Record<PreparationTool, boolean>;
  }

  private async writableDirs(): Promise<
    Record<PreparationStorageDir, boolean>
  > {
    const results = await Promise.all(
      PREPARATION_STORAGE_DIRS.map(name =>
        isWritableDir(resolveStorageDir(name)),
      ),
    );
    return Object.fromEntries(
      PREPARATION_STORAGE_DIRS.map((name, index) => [name, results[index]]),
    ) as Record<PreparationStorageDir, boolean>;
  }

  private async localMigrationNames(): Promise<string[]> {
    const root = join(process.cwd(), 'prisma', 'migrations');
    try {
      const entries = await readdir(root, { withFileTypes: true });
      const names = entries.filter(entry => entry.isDirectory());
      const withSql = await Promise.all(
        names.map(entry =>
          canAccess(join(root, entry.name, 'migration.sql'), constants.R_OK),
        ),
      );
      return names.filter((_, index) => withSql[index]).map(e => e.name);
    } catch {
      return [];
    }
  }

  private async appliedMigrationNames(): Promise<{
    reachable: boolean;
    names: Set<string> | null;
  }> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<null>(done => {
      timer = setTimeout(() => done(null), DATABASE_TIMEOUT_MS);
      timer.unref?.();
    });
    const query = (async () => {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
      } catch {
        return { reachable: false, names: null };
      }
      try {
        const rows = await this.prisma.$queryRaw<{ migration_name: string }[]>`
          SELECT migration_name FROM "_prisma_migrations"
          WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`;
        return {
          reachable: true,
          names: new Set(rows.map(row => row.migration_name)),
        };
      } catch {
        return { reachable: true, names: null };
      }
    })();
    try {
      return (
        (await Promise.race([query, timeout])) ?? {
          reachable: false,
          names: null,
        }
      );
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
