import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PreparationInstallJob, PreparationReport } from '../../hooks/useRootPreparation';
import { PreparationPageContainer } from './PreparationPageContainer';

const state: {
  report: PreparationReport | null;
  error: boolean;
  job: PreparationInstallJob | null;
} = { report: null, error: false, job: null };
const install = vi.fn();
const setEnabled = vi.fn();

vi.mock('../../hooks/useRootPreparation', async importOriginal => ({
  ...(await importOriginal<typeof import('../../hooks/useRootPreparation')>()),
  useRootPreparation: () => ({
    report: state.report,
    loading: false,
    refreshing: false,
    error: state.error,
    refetch: vi.fn(),
  }),
  usePreparationActions: () => ({
    job: state.job,
    isInstalling: state.job?.status === 'running',
    installError: null,
    toggleError: null,
    install,
    setEnabled,
    pendingToggleId: null,
    refreshReport: vi.fn(),
  }),
}));

const noAction = { installable: false, switchable: false, isEnabled: true };

const report = (overrides: Partial<PreparationReport> = {}): PreparationReport => ({
  environment: 'production',
  checkedAt: '2026-11-19T16:00:00.000Z',
  summary: { ok: 3, missing: 1, warning: 0, off: 1 },
  platform: {
    os: 'linux',
    label: 'Ubuntu 24.04',
    packageManager: 'apt',
    canElevate: true,
    composeEngine: 'podman',
    composeEnvFile: '.env.development',
    hasNvidiaGpu: false,
  },
  checks: [
    {
      id: 'node',
      group: 'runtime',
      need: 'required',
      status: 'ok',
      detail: 'v24.19.0',
      action: noAction,
    },
    {
      id: 'tool:ffmpeg',
      group: 'system',
      need: 'required',
      status: 'missing',
      action: {
        installable: true,
        switchable: false,
        isEnabled: true,
        manualCommand: 'sudo apt-get install -y --no-install-recommends ffmpeg',
      },
    },
    { id: 'env:JWT_SECRET', group: 'config', need: 'required', status: 'ok', action: noAction },
    {
      id: 'sidecar:MATTE_URL',
      group: 'sidecars',
      need: 'optional',
      status: 'ok',
      action: { installable: false, switchable: true, isEnabled: true },
    },
    {
      id: 'sidecar:GPU_WORKER_URL',
      group: 'sidecars',
      need: 'optional',
      status: 'off',
      action: {
        installable: false,
        blockedReason: 'needs-docker',
        switchable: true,
        isEnabled: false,
      },
    },
  ],
  ...overrides,
});

describe('PreparationPageContainer', () => {
  beforeEach(() => {
    state.report = report();
    state.error = false;
    state.job = null;
    install.mockReset();
    setEnabled.mockReset();
  });

  it('lists each check by group with its status and the platform', () => {
    render(<PreparationPageContainer />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Preparación del servidor' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Entorno de ejecución')).toBeInTheDocument();
    expect(screen.getByText('v24.19.0')).toBeInTheDocument();
    expect(screen.getByText('Falta 1 pieza obligatoria.')).toBeInTheDocument();
    expect(screen.getByText(/Ubuntu 24.04/)).toBeInTheDocument();
    expect(screen.getByText('Sin configurar')).toBeInTheDocument();
  });

  it('installs a missing tool with one button and shows its manual command on demand', () => {
    render(<PreparationPageContainer />);

    fireEvent.click(screen.getByRole('button', { name: 'Instalar' }));
    expect(install).toHaveBeenCalledWith('tool:ffmpeg');

    fireEvent.click(screen.getAllByRole('button', { name: 'Cómo' })[0]);
    expect(
      screen.getByText('sudo apt-get install -y --no-install-recommends ffmpeg'),
    ).toBeInTheDocument();
  });

  it('turns a configured engine off with its switch; an unconfigured one stays locked', () => {
    render(<PreparationPageContainer />);

    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    fireEvent.click(switches[0]);
    expect(setEnabled).toHaveBeenCalledWith('sidecar:MATTE_URL', false);
    expect(switches[1]).toBeDisabled();
  });

  it('shows why an engine cannot be started without opening Cómo', () => {
    render(<PreparationPageContainer />);

    expect(
      screen.getByText('Necesita Docker o Podman con compose junto al backend.'),
    ).toBeInTheDocument();
  });

  it('shows the progress and output of a running install instead of its button', () => {
    state.job = {
      id: 'job-1',
      checkId: 'tool:ffmpeg',
      status: 'running',
      startedAt: '2026-11-20T17:00:00.000Z',
      log: '$ sudo -n apt-get update\nLeyendo listas…',
    };
    render(<PreparationPageContainer />);

    expect(screen.getByText('Instalando…')).toBeInTheDocument();
    expect(screen.getByText(/Leyendo listas/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Instalar' })).not.toBeInTheDocument();
  });

  it('confirms when every required piece is present', () => {
    state.report = report({
      summary: { ok: 1, missing: 0, warning: 0, off: 0 },
      checks: [
        {
          id: 'node',
          group: 'runtime',
          need: 'required',
          status: 'ok',
          detail: 'v24.19.0',
          action: noAction,
        },
      ],
    });
    render(<PreparationPageContainer />);

    expect(screen.getByText('Todo lo obligatorio está listo.')).toBeInTheDocument();
  });

  it('keeps the manual guide when the server check fails', () => {
    state.report = null;
    state.error = true;
    render(<PreparationPageContainer />);

    expect(screen.getByText('No se pudo revisar el servidor')).toBeInTheDocument();
    expect(screen.getByText('Instalación manual completa (Debian / Ubuntu)')).toBeInTheDocument();
    expect(screen.getAllByText(/pnpm dev:https-lan/).length).toBeGreaterThan(0);
  });
});
