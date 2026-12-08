import {
  attachPreparationActions,
  planInstall,
  sidecarUrlVarOf,
  type PreparationPlatform,
} from './preparation-actions';
import type { PreparationCheck, PreparationReport } from './preparation-checks';

const ubuntu = (
  overrides: Partial<PreparationPlatform> = {},
): PreparationPlatform => ({
  os: 'linux',
  label: 'Ubuntu 24.04',
  packageManager: 'apt',
  isRoot: false,
  canElevate: true,
  composeEngine: 'docker',
  composeEnvFile: '.env',
  hasNvidiaGpu: true,
  hasPrismaCli: true,
  hasCustomTtsBinary: false,
  ...overrides,
});

const check = (
  id: string,
  status: PreparationCheck['status'],
  group: PreparationCheck['group'] = 'system',
): PreparationCheck => ({ id, group, need: 'required', status });

describe('planInstall', () => {
  it('installs system packages with sudo -n and a non-interactive apt', () => {
    const result = planInstall('tool:ffmpeg', ubuntu(), []);

    expect(result).toEqual({
      plan: {
        kind: 'commands',
        steps: [
          {
            command: 'sudo',
            args: [
              '-n',
              'env',
              'DEBIAN_FRONTEND=noninteractive',
              'apt-get',
              'update',
            ],
          },
          {
            command: 'sudo',
            args: [
              '-n',
              'env',
              'DEBIAN_FRONTEND=noninteractive',
              'apt-get',
              'install',
              '-y',
              '--no-install-recommends',
              'ffmpeg',
            ],
          },
        ],
      },
      manualCommand:
        'sudo apt-get update\nsudo apt-get install -y --no-install-recommends ffmpeg',
    });
  });

  it('runs the package manager directly as root and never elevates Homebrew', () => {
    const asRoot = planInstall(
      'tool:unzip',
      ubuntu({ isRoot: true, packageManager: 'dnf' }),
      [],
    );
    expect(asRoot).toMatchObject({
      plan: { steps: [{ command: 'dnf', args: ['install', '-y', 'unzip'] }] },
      manualCommand: 'dnf install -y unzip',
    });

    const mac = planInstall(
      'tool:ffmpeg',
      ubuntu({ os: 'darwin', packageManager: 'brew', canElevate: false }),
      [],
    );
    expect(mac).toMatchObject({
      plan: { steps: [{ command: 'brew', args: ['install', 'ffmpeg'] }] },
    });
  });

  it('falls back to the manual command when sudo asks for a password or there is no package manager', () => {
    expect(
      planInstall('tool:openssl', ubuntu({ canElevate: false }), []),
    ).toEqual({
      blockedReason: 'needs-sudo',
      manualCommand:
        'sudo apt-get update\nsudo apt-get install -y --no-install-recommends openssl',
    });
    expect(
      planInstall('font', ubuntu({ os: 'win32', packageManager: null }), []),
    ).toEqual({
      blockedReason: 'no-package-manager',
    });
  });

  it('needs Python before edge-tts, Postgres before migrations and Docker before an engine', () => {
    expect(
      planInstall('tool:edgeTts', ubuntu(), [check('tool:python3', 'missing')]),
    ).toMatchObject({
      blockedReason: 'needs-python',
    });
    expect(
      planInstall('tool:edgeTts', ubuntu(), [check('tool:python3', 'ok')]),
    ).toMatchObject({
      plan: {
        steps: [
          { command: 'python3' },
          {
            command: '.venv-voz/bin/pip',
            args: ['install', 'edge-tts==7.3.1'],
          },
        ],
      },
    });
    expect(
      planInstall('migrations', ubuntu(), [
        check('postgres', 'missing', 'database'),
      ]),
    ).toEqual({
      blockedReason: 'needs-database',
    });
    expect(
      planInstall('sidecar:MATTE_URL', ubuntu({ composeEngine: null }), []),
    ).toEqual({
      blockedReason: 'needs-docker',
    });
    expect(planInstall('sidecar:VOICE_CLONE_URL', ubuntu(), [])).toMatchObject({
      plan: {
        steps: [
          {
            command: 'docker',
            args: ['network', 'create', 'rd_uxideoar'],
            okIfFailed: true,
          },
          {
            command: 'docker',
            args: ['network', 'create', 'rd_proxy'],
            okIfFailed: true,
          },
          {
            command: 'docker',
            args: [
              'compose',
              '--profile',
              'voz',
              'up',
              '-d',
              '--build',
              'voice-clone',
            ],
          },
        ],
      },
    });
  });

  it('only knows the allowlist: anything else is manual', () => {
    expect(planInstall('node', ubuntu(), [])).toEqual({
      blockedReason: 'manual-only',
    });
    expect(planInstall('env:JWT_SECRET', ubuntu(), [])).toEqual({
      blockedReason: 'manual-only',
    });
    expect(planInstall('tool:rm -rf /', ubuntu(), [])).toEqual({
      blockedReason: 'manual-only',
    });
    expect(sidecarUrlVarOf('sidecar:GPU_WORKER_URL')).toBe('GPU_WORKER_URL');
    expect(sidecarUrlVarOf('env:JWT_SECRET')).toBeNull();
  });
});

describe('planInstall for engines', () => {
  it('points compose at .env.development with Podman when there is no .env', () => {
    const result = planInstall(
      'sidecar:MOTION_RENDERER_URL',
      ubuntu({ composeEngine: 'podman', composeEnvFile: '.env.development' }),
      [],
    );

    expect(result).toEqual({
      plan: {
        kind: 'commands',
        steps: [
          { command: 'ln', args: ['-sfn', '.env.development', '.env'] },
          {
            command: 'podman',
            args: ['network', 'create', 'rd_uxideoar'],
            okIfFailed: true,
          },
          {
            command: 'podman',
            args: ['network', 'create', 'rd_proxy'],
            okIfFailed: true,
          },
          {
            command: 'podman',
            args: [
              'compose',
              '--profile',
              'motion',
              'up',
              '-d',
              '--build',
              'motion',
            ],
            env: { ENV_FILE: '.env.development' },
          },
        ],
      },
      manualCommand:
        'ln -sfn .env.development .env\npodman network create rd_uxideoar\npodman network create rd_proxy\nENV_FILE=.env.development podman compose --profile motion up -d --build motion',
    });
  });

  it('blocks the button without an env file or, for the GPU worker, without NVIDIA', () => {
    expect(
      planInstall(
        'sidecar:MANIM_RENDERER_URL',
        ubuntu({ composeEnvFile: null }),
        [],
      ),
    ).toMatchObject({
      blockedReason: 'needs-env-file',
    });
    expect(
      planInstall(
        'sidecar:GPU_WORKER_URL',
        ubuntu({ hasNvidiaGpu: false }),
        [],
      ),
    ).toMatchObject({
      blockedReason: 'needs-nvidia',
    });
  });
});

describe('attachPreparationActions', () => {
  const report: PreparationReport = {
    environment: 'development',
    checkedAt: '2026-11-20T17:00:00.000Z',
    summary: { ok: 3, missing: 1, warning: 0, off: 1 },
    checks: [
      check('tool:ffmpeg', 'ok'),
      check('tool:unzip', 'missing'),
      check('dir:ASSETS_DIR', 'ok', 'storage'),
      {
        id: 'sidecar:MATTE_URL',
        group: 'sidecars',
        need: 'optional',
        status: 'ok',
      },
      {
        id: 'sidecar:GPU_WORKER_URL',
        group: 'sidecars',
        need: 'optional',
        status: 'off',
      },
    ],
  };

  it('offers a button only for what is missing and a switch only for optional engines', () => {
    const withActions = attachPreparationActions(report, ubuntu(), [
      'MATTE_URL',
    ]);
    const byId = Object.fromEntries(
      withActions.checks.map(item => [item.id, item.action]),
    );

    expect(byId['tool:ffmpeg']).toMatchObject({
      installable: false,
      switchable: false,
    });
    expect(byId['tool:unzip']).toMatchObject({
      installable: true,
      switchable: false,
    });
    expect(byId['dir:ASSETS_DIR']).toMatchObject({ installable: false });
    expect(byId['sidecar:MATTE_URL']).toMatchObject({
      switchable: true,
      isEnabled: false,
    });
    expect(byId['sidecar:GPU_WORKER_URL']).toMatchObject({
      installable: true,
      switchable: true,
      isEnabled: false,
    });
    expect(withActions.platform).toEqual({
      os: 'linux',
      label: 'Ubuntu 24.04',
      packageManager: 'apt',
      canElevate: true,
      composeEngine: 'docker',
      composeEnvFile: '.env',
      hasNvidiaGpu: true,
    });
  });
});
