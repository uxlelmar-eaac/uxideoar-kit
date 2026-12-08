/**
 * What ROOT can do from «Preparación» for each check on this machine: run a
 * fixed install recipe (allowlist; no input from the request ever reaches a
 * command), or copy the manual command when the server cannot do it itself.
 * Optional engines also get an on/off switch the app respects.
 * Pure: the platform facts come from the infrastructure probe.
 */
import type { PreparationCheck, PreparationReport } from './preparation-checks';
import {
  planSidecarInstall,
  SIDECAR_PREFIX,
} from './preparation-actions.sidecars';

export type PackageManager = 'apt' | 'dnf' | 'apk' | 'pacman' | 'brew';

export interface PreparationPlatform {
  /** `linux`, `darwin`, `win32`… */
  readonly os: string;
  /** Pretty name from /etc/os-release or the OS, for display only. */
  readonly label: string;
  readonly packageManager: PackageManager | null;
  readonly isRoot: boolean;
  /** Root, or `sudo -n` works without a password. */
  readonly canElevate: boolean;
  /** CLI whose `compose` answers, with docker-compose.yml next to the API. */
  readonly composeEngine: ComposeEngine | null;
  /** First env file compose can load for its services (`ENV_FILE`), or null. */
  readonly composeEnvFile: string | null;
  /** `nvidia-smi -L` lists a GPU: the GPU worker can reserve it. */
  readonly hasNvidiaGpu: boolean;
  readonly hasPrismaCli: boolean;
  /** RENDER_TTS_BIN points somewhere else: the venv recipe would not help. */
  readonly hasCustomTtsBinary: boolean;
}

export type ComposeEngine = 'docker' | 'podman';

export interface InstallStep {
  readonly command: string;
  readonly args: readonly string[];
  /** Extra variables for this step only; values come from the platform probe. */
  readonly env?: Readonly<Record<string, string>>;
  /** Non-zero exit still continues (e.g. `network create` when it already exists). */
  readonly okIfFailed?: boolean;
}

export type InstallPlan =
  | { readonly kind: 'commands'; readonly steps: readonly InstallStep[] }
  | { readonly kind: 'mkdir'; readonly storageDir: string };

export type InstallBlockedReason =
  | 'no-package-manager'
  | 'needs-sudo'
  | 'needs-docker'
  | 'needs-env-file'
  | 'needs-nvidia'
  | 'needs-python'
  | 'needs-database'
  | 'manual-only';

export interface PreparationAction {
  readonly installable: boolean;
  readonly blockedReason?: InstallBlockedReason;
  /** Platform-specific command to copy; absent when the frontend copy fits better. */
  readonly manualCommand?: string;
  readonly switchable: boolean;
  /** Only meaningful when `switchable`. */
  readonly isEnabled: boolean;
}

export interface PreparationReportWithActions extends PreparationReport {
  readonly platform: Pick<
    PreparationPlatform,
    | 'os'
    | 'label'
    | 'packageManager'
    | 'canElevate'
    | 'composeEngine'
    | 'composeEnvFile'
    | 'hasNvidiaGpu'
  >;
  readonly checks: readonly (PreparationCheck & {
    readonly action: PreparationAction;
  })[];
}

export {
  SIDECAR_COMPOSE_SERVICES,
  sidecarUrlVarOf,
} from './preparation-actions.sidecars';

type PackageNames = Partial<Record<PackageManager, readonly string[]>>;

const everywhere = (name: string): PackageNames => ({
  apt: [name],
  dnf: [name],
  apk: [name],
  pacman: [name],
  brew: [name],
});

/** The allowlist of system packages, per package manager. */
const SYSTEM_PACKAGES: Readonly<Record<string, PackageNames>> = {
  'tool:ffmpeg': everywhere('ffmpeg'),
  'tool:ffprobe': everywhere('ffmpeg'),
  'tool:openssl': everywhere('openssl'),
  'tool:unzip': everywhere('unzip'),
  'tool:python3': {
    apt: ['python3', 'python3-venv'],
    dnf: ['python3'],
    apk: ['python3'],
    pacman: ['python'],
    brew: ['python'],
  },
  font: {
    apt: ['fonts-dejavu-core'],
    dnf: ['dejavu-sans-fonts'],
    apk: ['font-dejavu'],
    pacman: ['ttf-dejavu'],
  },
};

export const EDGE_TTS_VERSION = '7.3.1';

const packageSteps = (
  manager: PackageManager,
  names: readonly string[],
): InstallStep[] => {
  switch (manager) {
    case 'apt':
      return [
        { command: 'apt-get', args: ['update'] },
        {
          command: 'apt-get',
          args: ['install', '-y', '--no-install-recommends', ...names],
        },
      ];
    case 'dnf':
      return [{ command: 'dnf', args: ['install', '-y', ...names] }];
    case 'apk':
      return [{ command: 'apk', args: ['add', '--no-cache', ...names] }];
    case 'pacman':
      return [
        {
          command: 'pacman',
          args: ['-S', '--noconfirm', '--needed', ...names],
        },
      ];
    case 'brew':
      return [{ command: 'brew', args: ['install', ...names] }];
  }
};

/** Homebrew refuses root; every other manager needs it. */
const elevate = (
  platform: PreparationPlatform,
  step: InstallStep,
): InstallStep => {
  if (platform.packageManager === 'brew' || platform.isRoot) return step;
  const args =
    step.command === 'apt-get'
      ? [
          '-n',
          'env',
          'DEBIAN_FRONTEND=noninteractive',
          step.command,
          ...step.args,
        ]
      : ['-n', step.command, ...step.args];
  return { command: 'sudo', args };
};

export const describeSteps = (steps: readonly InstallStep[]): string =>
  steps
    .map(step =>
      [
        ...Object.entries(step.env ?? {}).map(
          ([name, value]) => `${name}=${value}`,
        ),
        step.command,
        ...step.args,
      ]
        .map(part => (/[\s"'<>|&;]/.test(part) ? `"${part}"` : part))
        .join(' '),
    )
    .join('\n');

const commandsPlan = (steps: readonly InstallStep[]): InstallPlan => ({
  kind: 'commands',
  steps,
});

type PlanResult =
  | { readonly plan: InstallPlan; readonly manualCommand?: string }
  | {
      readonly blockedReason: InstallBlockedReason;
      readonly manualCommand?: string;
    };

const isPresent = (checks: readonly PreparationCheck[], id: string): boolean =>
  checks.some(check => check.id === id && check.status === 'ok');

function systemPackagePlan(
  id: string,
  platform: PreparationPlatform,
): PlanResult | null {
  const names = SYSTEM_PACKAGES[id];
  if (!names) return null;
  const manager = platform.packageManager;
  const packages = manager ? names[manager] : undefined;
  if (!manager || !packages) return { blockedReason: 'no-package-manager' };
  const sudoPrefix = manager === 'brew' || platform.isRoot ? '' : 'sudo ';
  const manualCommand = packageSteps(manager, packages)
    .map(step => sudoPrefix + describeSteps([step]))
    .join('\n');
  if (manager !== 'brew' && !platform.canElevate) {
    return { blockedReason: 'needs-sudo', manualCommand };
  }
  return {
    plan: commandsPlan(
      packageSteps(manager, packages).map(step => elevate(platform, step)),
    ),
    manualCommand,
  };
}

/**
 * The install plan for one check id on this platform, or why a button cannot
 * do it. Unknown ids get `manual-only`: the allowlist is this function.
 */
export function planInstall(
  id: string,
  platform: PreparationPlatform,
  checks: readonly PreparationCheck[],
): PlanResult {
  const systemPlan = systemPackagePlan(id, platform);
  if (systemPlan) return systemPlan;

  if (id === 'tool:edgeTts') {
    const steps: InstallStep[] = [
      { command: 'python3', args: ['-m', 'venv', '.venv-voz'] },
      {
        command: '.venv-voz/bin/pip',
        args: ['install', `edge-tts==${EDGE_TTS_VERSION}`],
      },
    ];
    const manualCommand = describeSteps(steps);
    if (platform.os === 'win32' || platform.hasCustomTtsBinary) {
      return { blockedReason: 'manual-only', manualCommand };
    }
    if (!isPresent(checks, 'tool:python3')) {
      return { blockedReason: 'needs-python', manualCommand };
    }
    return { plan: commandsPlan(steps), manualCommand };
  }

  if (id.startsWith('dir:')) {
    return { plan: { kind: 'mkdir', storageDir: id.slice('dir:'.length) } };
  }

  if (id === 'migrations') {
    const steps: InstallStep[] = [
      { command: 'node_modules/.bin/prisma', args: ['migrate', 'deploy'] },
    ];
    if (!platform.hasPrismaCli) return { blockedReason: 'manual-only' };
    if (!isPresent(checks, 'postgres'))
      return { blockedReason: 'needs-database' };
    return { plan: commandsPlan(steps), manualCommand: describeSteps(steps) };
  }

  const sidecar = planSidecarInstall(id, platform, describeSteps);
  if (sidecar) return sidecar;

  return { blockedReason: 'manual-only' };
}

/** Adds the platform and, per check, the install button and switch state. */
export function attachPreparationActions(
  report: PreparationReport,
  platform: PreparationPlatform,
  switchedOff: readonly string[],
): PreparationReportWithActions {
  const off = new Set(switchedOff);
  const checks = report.checks.map(check => {
    const result = planInstall(check.id, platform, report.checks);
    const switchable = check.id.startsWith(SIDECAR_PREFIX);
    const action: PreparationAction = {
      installable: check.status !== 'ok' && 'plan' in result,
      ...('blockedReason' in result
        ? { blockedReason: result.blockedReason }
        : {}),
      ...(result.manualCommand ? { manualCommand: result.manualCommand } : {}),
      switchable,
      // A configured engine that does not answer (`warning`) is still switched on.
      isEnabled: switchable
        ? (check.status === 'ok' || check.status === 'warning') &&
          !off.has(check.id.slice(SIDECAR_PREFIX.length))
        : true,
    };
    return { ...check, action };
  });
  return {
    ...report,
    platform: {
      os: platform.os,
      label: platform.label,
      packageManager: platform.packageManager,
      canElevate: platform.canElevate,
      composeEngine: platform.composeEngine,
      composeEnvFile: platform.composeEnvFile,
      hasNvidiaGpu: platform.hasNvidiaGpu,
    },
    checks,
  };
}
