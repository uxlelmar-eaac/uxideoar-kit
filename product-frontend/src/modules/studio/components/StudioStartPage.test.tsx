import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FALLBACK_CARDS } from '../hooks/useStyleCards';
import StudioStartPage from './StudioStartPage';

const { post, get, push } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), push: vi.fn() }));

vi.mock('@/common/api/HttpClient', () => ({
  httpClient: {
    post: (...args: unknown[]) => post(...args),
    get: (...args: unknown[]) => get(...args),
    delete: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const renderStart = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StudioStartPage />
    </QueryClientProvider>,
  );

describe('StudioStartPage', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
    push.mockReset();
    get.mockResolvedValue(FALLBACK_CARDS);
    post.mockImplementation((path: string, body: Record<string, unknown>) =>
      Promise.resolve(path === '/studio/projects' ? { ...body, id: 'proj-9' } : {}),
    );
  });

  it('empieza por el estilo y muestra todas las tarjetas', () => {
    renderStart();
    expect(screen.getByRole('heading', { name: '¿Qué tipo de video quieres?' })).toBeInTheDocument();
    const estilos = screen.getByRole('list', { name: 'Estilos' });
    for (const name of ['Noticiero', 'Explicativo', 'Reel', 'Documental', 'Cita', 'Nuevo estilo']) {
      expect(estilos).toHaveTextContent(name);
    }
    expect(screen.queryByLabelText('Tema')).not.toBeInTheDocument();
  });

  it('Cita lleva al tema con Facebook marcado en la columna de formatos', async () => {
    const user = userEvent.setup();
    renderStart();
    await user.click(screen.getByRole('button', { name: /Cita/ }));

    expect(screen.getByRole('heading', { name: '¿De qué quieres el video?' })).toBeInTheDocument();
    const formats = screen.getByRole('navigation', { name: 'Formatos' });
    const activeFormat = within(formats).getByRole('button', { current: true });
    expect(activeFormat).toHaveTextContent('Facebook');
    expect(activeFormat).toHaveTextContent('1:1');
  });

  it('crea el proyecto con tema y formato y abre su página', async () => {
    const user = userEvent.setup();
    renderStart();
    await user.click(screen.getByRole('button', { name: /Explicativo/ }));

    const create = screen.getByRole('button', { name: 'Crear video' });
    expect(create).toBeDisabled();
    await user.type(screen.getByLabelText('Tema'), 'cómo ahorrar agua');
    await user.click(
      within(screen.getByRole('navigation', { name: 'Formatos' })).getByRole('button', { name: /TikTok/ }),
    );
    await user.click(create);

    expect(post).toHaveBeenCalledWith(
      '/studio/projects',
      expect.objectContaining({
        styleId: 'explicativo',
        formatId: 'tiktok',
        brief: 'cómo ahorrar agua',
      }),
    );
    await waitFor(() => expect(push).toHaveBeenCalledWith('/app/studio/proj-9?auto=1'));
  });

  it('vuelve al paso de estilos sin perder el tema', async () => {
    const user = userEvent.setup();
    renderStart();
    await user.click(screen.getByRole('button', { name: /Reel/ }));
    await user.type(screen.getByLabelText('Tema'), 'tres trucos');
    await user.click(screen.getByRole('button', { name: /Cambiar estilo/ }));
    await user.click(screen.getByRole('button', { name: /Documental/ }));
    expect(screen.getByLabelText('Tema')).toHaveValue('tres trucos');
  });
});
