import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DoctorView } from './DoctorView';

const renderWithClient = (
  ui: React.ReactElement,
): ReturnType<typeof render> => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
};

const DOCTOR_REPORT = {
  ready: false,
  checkedAt: '2026-12-07T10:00:00.000Z',
  checks: [
    {
      id: 'docker_cli',
      label: 'Docker CLI',
      status: 'ok',
      required: true,
      detail: 'Docker 27.3.1 disponible.',
    },
    {
      id: 'docker_daemon',
      label: 'Demonio de Docker',
      status: 'error',
      required: true,
      detail: 'El demonio no responde.',
      remediation: 'Abre Docker Desktop.',
    },
    {
      id: 'gpu_nvidia',
      label: 'GPU NVIDIA (perfil gpu)',
      status: 'off',
      required: false,
      detail: 'Perfil GPU desactivado.',
    },
  ],
};

describe('DoctorView (Diagnóstico)', () => {
  it('lista los checks con su estado, detalle y sugerencia', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify(DOCTOR_REPORT), { status: 200 }),
        ),
    );

    renderWithClient(<DoctorView />);

    await waitFor(() => {
      expect(screen.getByText('Docker CLI')).toBeInTheDocument();
    });
    expect(screen.getByText('Demonio de Docker')).toBeInTheDocument();
    expect(screen.getByText('El demonio no responde.')).toBeInTheDocument();
    expect(
      screen.getByText(/Sugerencia: Abre Docker Desktop\./),
    ).toBeInTheDocument();
    expect(screen.getByText('Faltan prerequisitos')).toBeInTheDocument();
    expect(screen.getByText('opcional')).toBeInTheDocument();
  });

  it('muestra el aviso de éxito cuando el equipo está listo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            ready: true,
            checkedAt: '2026-12-07T10:00:00.000Z',
            checks: [
              {
                id: 'docker_cli',
                label: 'Docker CLI',
                status: 'ok',
                required: true,
                detail: 'Docker disponible.',
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    renderWithClient(<DoctorView />);

    await waitFor(() => {
      expect(screen.getByText('Todo listo')).toBeInTheDocument();
    });
    expect(
      screen.getByRole('button', { name: /volver a comprobar/i }),
    ).toBeEnabled();
  });
});
