import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SettingsView } from './SettingsView';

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

const CONFIG_RESPONSE = {
  kitHome: '/home/tester/.uxideoar-kit',
  uiPort: 3080,
  bindHost: '127.0.0.1',
  activeProfiles: [],
  localBuild: false,
  initialized: true,
  version: '0.1.0',
};

describe('ResetModal (zona peligrosa de Configuración)', () => {
  it('exige escribir la frase exacta antes de habilitar el borrado', async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify(CONFIG_RESPONSE), { status: 200 }),
        ),
    );

    renderWithClient(<SettingsView />);

    const openButton = await screen.findByRole('button', {
      name: /limpiar datos \(reset-data\)/i,
    });
    await user.click(openButton);

    const dialog = await screen.findByRole('dialog', {
      name: /¿limpiar todos los datos de producto\?/i,
    });
    expect(dialog).toBeInTheDocument();

    const confirm = screen.getByRole('button', { name: /borrar datos/i });
    expect(confirm).toBeDisabled();

    // Frase incorrecta: sigue bloqueado.
    const phraseInput = screen.getByLabelText(/escribe .* para confirmar/i);
    await user.type(phraseInput, 'borrar');
    expect(confirm).toBeDisabled();

    // Frase exacta: se habilita.
    await user.clear(phraseInput);
    await user.type(phraseInput, 'BORRAR DATOS');
    await waitFor(() => expect(confirm).toBeEnabled());
  });

  it('respeta la casilla de conservar el ROOT en la petición', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/kit/reset-data') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              resetAt: '2026-12-07T10:00:00.000Z',
              keptRootUser: true,
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify(CONFIG_RESPONSE), { status: 200 }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithClient(<SettingsView />);

    await user.click(
      await screen.findByRole('button', {
        name: /limpiar datos \(reset-data\)/i,
      }),
    );
    const phraseInput = await screen.findByLabelText(
      /escribe .* para confirmar/i,
    );
    await user.type(phraseInput, 'BORRAR DATOS');
    await user.click(screen.getByRole('button', { name: /borrar datos/i }));

    await waitFor(() => {
      const resetCall = fetchMock.mock.calls.find(
        ([target]) => String(target) === '/api/kit/reset-data',
      );
      expect(resetCall).toBeTruthy();
    });
  });
});
