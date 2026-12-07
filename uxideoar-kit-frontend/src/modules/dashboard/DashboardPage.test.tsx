import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DashboardView } from './DashboardView';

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

const STATUS_RESPONSE = {
  running: true,
  uiUrl: 'http://127.0.0.1:3080',
  containers: [
    { name: 'uxideoar-kit-db', state: 'running', health: 'healthy' },
  ],
  backendHealth: {
    database: true,
    render: { ffmpeg: true, ffprobe: true, edgeTts: true },
    sidecars: { motion: { state: 'off' } },
  },
  activeProfiles: [],
  version: '0.1.0',
};

describe('DashboardView (Inicio)', () => {
  it('muestra el stack activo, el botón Abrir Uxideoar y la salud del motor', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/status')) {
        return Promise.resolve(
          new Response(JSON.stringify(STATUS_RESPONSE), { status: 200 }),
        );
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithClient(<DashboardView />);

    await waitFor(() => {
      expect(
        screen.getByRole('link', { name: /abrir uxideoar/i }),
      ).toHaveAttribute('href', 'http://127.0.0.1:3080');
    });
    expect(screen.getByText('uxideoar-kit-db')).toBeInTheDocument();
    expect(screen.getByText('Base de datos')).toBeInTheDocument();
    expect(screen.getByText('FFmpeg')).toBeInTheDocument();
    expect(screen.getByText('Edge-TTS (voz)')).toBeInTheDocument();
    expect(screen.getByText('Sidecar motion')).toBeInTheDocument();
  });

  it('muestra Detenido y el botón Iniciar cuando el stack no corre', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            running: false,
            uiUrl: 'http://127.0.0.1:3080',
            containers: [],
            backendHealth: null,
            activeProfiles: [],
            version: '0.1.0',
          }),
          { status: 200 },
        ),
      ),
    );

    renderWithClient(<DashboardView />);

    await screen.findByText('Detenido');
    expect(
      screen.getByRole('button', { name: /iniciar uxideoar/i }),
    ).toBeEnabled();
    expect(screen.getByRole('button', { name: /detener/i })).toBeDisabled();
  });

  it('muestra el error de la API si la operación falla', async () => {
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/status')) {
        return Promise.resolve(
          new Response(JSON.stringify({ ...STATUS_RESPONSE, running: false }), {
            status: 200,
          }),
        );
      }
      if (url.includes('/stack/start')) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: 'Docker no responde.' }), {
            status: 500,
          }),
        );
      }
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithClient(<DashboardView />);
    const startButton = await screen.findByRole('button', {
      name: /iniciar uxideoar/i,
    });
    startButton.click();

    await waitFor(() => {
      expect(screen.getByText(/Docker no responde/i)).toBeInTheDocument();
    });
  });
});
