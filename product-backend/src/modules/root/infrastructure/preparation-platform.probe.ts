import { Injectable } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import { access, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  ComposeEngine,
  PackageManager,
  PreparationPlatform,
} from '../domain/preparation-actions';

const PROBE_TIMEOUT_MS = 3000;
const CACHE_MS = 60_000;

/** Checked in this order: the first one present on PATH wins. */
const PACKAGE_MANAGERS: readonly PackageManager[] = [
  'apt',
  'dnf',
  'apk',
  'pacman',
  'brew',
];
const PACKAGE_MANAGER_BINARY: Record<PackageManager, [string, string[]]> = {
  apt: ['apt-get', ['--version']],
  dnf: ['dnf', ['--version']],
  apk: ['apk', ['--version']],
  pacman: ['pacman', ['--version']],
  brew: ['brew', ['--version']],
};

const runsOk = (command: string, args: string[]): Promise<boolean> =>
  new Promise(done => {
    execFile(command, args, { timeout: PROBE_TIMEOUT_MS }, error =>
      done(!error),
    );
  });

/** Compose interpolates `${ENV_FILE:-.env}`; these are the names this repo uses. */
const COMPOSE_ENV_FILE_CANDIDATES = (nodeEnv: string): string[] => [
  '.env',
  `.env.${nodeEnv}`,
  '.env.development',
  '.env.production',
];

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path, constants.F_OK);
    return true;
  } catch {
    return false;
  }
};

async function osLabel(os: string): Promise<string> {
  if (os === 'darwin') return 'macOS';
  if (os === 'win32') return 'Windows';
  try {
    const text = await readFile('/etc/os-release', 'utf8');
    const pretty = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(text)?.[1];
    return pretty ?? 'Linux';
  } catch {
    return os;
  }
}

/** What this machine allows the install buttons to do; cached for a minute. */
@Injectable()
export class PreparationPlatformProbe {
  private cached: { at: number; platform: PreparationPlatform } | null = null;

  async detect(): Promise<PreparationPlatform> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) {
      return this.cached.platform;
    }
    const os = process.platform;
    const isRoot = process.getuid?.() === 0;
    const [
      label,
      packageManager,
      canSudo,
      composeEngine,
      composeEnvFile,
      hasNvidiaGpu,
      hasPrismaCli,
    ] = await Promise.all([
      osLabel(os),
      this.packageManager(os),
      isRoot || os === 'win32'
        ? Promise.resolve(isRoot)
        : runsOk('sudo', ['-n', 'true']),
      this.composeEngine(),
      this.composeEnvFile(),
      runsOk('nvidia-smi', ['-L']),
      exists(join(process.cwd(), 'node_modules', '.bin', 'prisma')),
    ]);
    const platform: PreparationPlatform = {
      os,
      label,
      packageManager,
      isRoot,
      canElevate: canSudo,
      composeEngine,
      composeEnvFile,
      hasNvidiaGpu,
      hasPrismaCli,
      hasCustomTtsBinary: Boolean(process.env.RENDER_TTS_BIN?.trim()),
    };
    this.cached = { at: Date.now(), platform };
    return platform;
  }

  forget(): void {
    this.cached = null;
  }

  /** Docker first; Podman when only it is installed (its docker shim also counts as docker). */
  private async composeEngine(): Promise<ComposeEngine | null> {
    if (!(await exists(join(process.cwd(), 'docker-compose.yml')))) return null;
    // `compose version` works without a daemon; Levantar needs the API socket.
    if (!(await this.composeDaemonReachable())) return null;
    if (await runsOk('docker', ['compose', 'version'])) return 'docker';
    if (await runsOk('podman', ['compose', 'version'])) return 'podman';
    return null;
  }

  /** `DOCKER_HOST=unix://…` must point at a live socket (Podman user API). */
  private async composeDaemonReachable(): Promise<boolean> {
    const host = process.env.DOCKER_HOST?.trim();
    if (host?.startsWith('unix://')) {
      return exists(host.slice('unix://'.length));
    }
    // No DOCKER_HOST: accept when either CLI can list compose projects.
    return (
      (await runsOk('docker', ['compose', 'ls'])) ||
      (await runsOk('podman', ['compose', 'ls']))
    );
  }

  /** Only checks that the file exists; it is never read. */
  private async composeEnvFile(): Promise<string | null> {
    const configured = process.env.ENV_FILE?.trim();
    const candidates = configured
      ? [configured]
      : COMPOSE_ENV_FILE_CANDIDATES(process.env.NODE_ENV ?? 'development');
    for (const name of candidates) {
      if (await exists(join(process.cwd(), name))) return name;
    }
    return null;
  }

  private async packageManager(os: string): Promise<PackageManager | null> {
    if (os === 'win32') return null;
    const candidates = os === 'darwin' ? (['brew'] as const) : PACKAGE_MANAGERS;
    for (const manager of candidates) {
      if (await runsOk(...PACKAGE_MANAGER_BINARY[manager])) return manager;
    }
    return null;
  }
}
