import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { FALLBACK_CARDS } from '../hooks/useStyleCards';
import {
  emptyProgress,
  get,
  mockGet,
  openStage,
  post,
  queuedJob,
  renderJobPayload,
  renderPage,
  resetStudioMocks,
  studioProject,
} from './studioPageTestFixtures';

describe('StudioPage — advanced composer', () => {
  beforeEach(() => {
    resetStudioMocks();
  });

  it('manda el audio propio y no la voz del catálogo', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    get.mockImplementation((path: string) => {
      if (path === '/assets') {
        return Promise.resolve([
          { id: 9, name: 'mi-voz.wav', kind: 'AUDIO', mimeType: 'audio/wav' },
        ]);
      }
      if (path === '/styles/cards') {
        return Promise.resolve(FALLBACK_CARDS);
      }
      if (typeof path === 'string' && path.includes('/stages')) {
        return Promise.resolve(emptyProgress);
      }
      if (typeof path === 'string' && path.includes('/messages')) {
        return Promise.resolve([]);
      }
      if (path === '/research' || path === '/scripts' || path === '/studio/projects') {
        return Promise.resolve([]);
      }
      return Promise.resolve(queuedJob);
    });
    renderPage();

    await openStage(user, 'Voz y música');
    const narration = await screen.findByLabelText('Narración propia');
    await waitFor(() => expect(narration).toHaveTextContent('mi-voz.wav'));
    await user.selectOptions(narration, '9');
    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({ narrationAssetId: 9, voiceEnabled: true }),
    );
    expect(renderJobPayload()).not.toHaveProperty('voiceId');
  });

  it('manda los segundos de la escena cuando el campo tiene número', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Una escena.');
    await openStage(user, 'Escenas');
    await user.click(screen.getByRole('button', { name: 'Dividir guion en escenas' }));
    await user.click(screen.getByRole('tab', { name: 'Movimiento' }));
    await user.type(screen.getByLabelText('Duración (segundos)'), '7');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        scenes: [expect.objectContaining({ text: 'Una escena.', durationSeconds: 7 })],
      }),
    );
  });

  it('reparte solo fotos de la biblioteca, una por escena', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    get.mockImplementation((path: string) => {
      if (path === '/assets') {
        return Promise.resolve([
          { id: 9, name: 'mi-voz.wav', kind: 'AUDIO', mimeType: 'audio/wav' },
          { id: 4, name: 'foto.png', kind: 'IMAGE', mimeType: 'image/png' },
        ]);
      }
      if (path === '/styles/cards') {
        return Promise.resolve(FALLBACK_CARDS);
      }
      if (path === '/research' || path === '/scripts') {
        return Promise.resolve([]);
      }
      if (typeof path === 'string' && path.includes('/stages')) {
        return Promise.resolve(emptyProgress);
      }
      if (typeof path === 'string' && path.includes('/messages')) {
        return Promise.resolve([]);
      }
      return Promise.resolve(queuedJob);
    });
    renderPage();

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Una escena.');
    await openStage(user, 'Escenas');
    await user.click(screen.getByRole('button', { name: 'Dividir guion en escenas' }));
    const repartir = await screen.findByRole('button', { name: 'Repartir fotos' });
    await waitFor(() => expect(repartir).toBeEnabled());
    await user.click(repartir);

    await user.click(screen.getByRole('tab', { name: 'Imagen' }));
    expect(screen.getByLabelText('Elegir de la biblioteca')).toHaveValue('4');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        scenes: [expect.objectContaining({ backgroundId: 4 })],
      }),
    );
  });

  it('manda el look barra y omite el plano', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Escenas');
    await user.selectOptions(screen.getByLabelText('Look'), 'barra');
    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({ lookId: 'barra' }),
    );
  });

  it('no manda lookId cuando el look es plano', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(renderJobPayload()).not.toHaveProperty('lookId');
  });

  it('manda el look mono', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Escenas');
    await user.selectOptions(screen.getByLabelText('Look'), 'mono');
    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({ lookId: 'mono' }),
    );
  });

  it('pide tres ángulos y deja el elegido en el guion', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({ angles: ['Uno', 'Dos', 'Tres'] });
    mockGet(queuedJob);
    renderPage();

    await user.type(screen.getByLabelText('Tema'), 'cómo ahorrar agua');
    await openStage(user, 'Guion');
    await user.click(screen.getByRole('button', { name: 'Tres ángulos' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs/scripts/angles',
      expect.objectContaining({ topic: 'cómo ahorrar agua' }),
      { timeoutMs: expect.any(Number) },
    );
    await user.click(await screen.findByRole('button', { name: 'Dos' }));
    expect(screen.getByLabelText('Guion')).toHaveValue('Dos');
  });

  it('restaura el estilo guardado en este navegador', async () => {
    const user = userEvent.setup();
    const memory: Record<string, string> = {
      'uxideoar.studio-style': JSON.stringify({
        styleId: 'explicativo',
        formatId: 'youtube',
        templateId: 'explainer-horizontal',
        tone: 'directo',
        lookId: 'barra',
        musicAssetId: null,
      }),
    };
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => memory[key] ?? null,
        setItem: (key: string, value: string) => {
          memory[key] = value;
        },
        removeItem: (key: string) => {
          delete memory[key];
        },
      },
    });
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Guion');
    await user.click(screen.getByRole('button', { name: 'Usar estilo' }));

    expect(screen.getByLabelText('Tono')).toHaveValue('directo');
    await openStage(user, 'Escenas');
    expect(screen.getByLabelText('Look')).toHaveValue('barra');
  });

  it('crea un trabajo por tema y omite la línea corta', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(queuedJob);
    renderPage();

    await openStage(user, 'Video');
    await user.click(screen.getByText('Varios videos a la vez'));
    await user.type(
      screen.getByLabelText('Varios temas'),
      'cómo ahorrar agua\nok\ncómo separar la basura',
    );
    await user.click(screen.getByRole('button', { name: 'Un video por tema' }));

    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenNthCalledWith(
      1,
      '/render-jobs',
      expect.objectContaining({ scriptText: 'cómo ahorrar agua' }),
    );
    expect(post).toHaveBeenNthCalledWith(
      2,
      '/render-jobs',
      expect.objectContaining({ scriptText: 'cómo separar la basura' }),
    );
  });

  it('un proyecto Cita apaga la voz y usa quote-card', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    get.mockImplementation((path: string) => {
      if (path === '/studio/projects/proj-cita') {
        return Promise.resolve({
          project: { ...studioProject, id: 'proj-cita', styleId: 'cita', formatId: 'facebook' },
          progress: emptyProgress,
        });
      }
      if (path === '/assets') return Promise.resolve([]);
      if (path === '/styles/cards') return Promise.resolve(FALLBACK_CARDS);
      if (typeof path === 'string' && path.includes('/stages')) return Promise.resolve(emptyProgress);
      if (typeof path === 'string' && path.includes('/messages')) return Promise.resolve([]);
      return Promise.resolve(null);
    });
    renderPage({ projectId: 'proj-cita' });

    await waitFor(() => expect(get).toHaveBeenCalledWith('/studio/projects/proj-cita'));
    await openStage(user, 'Voz y música');
    await waitFor(() => expect(screen.getByLabelText('Narrar con voz')).not.toBeChecked());

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Una cita corta.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/render-jobs',
        expect.objectContaining({
          templateId: 'quote-card',
          scriptText: 'Una cita corta.',
          voiceEnabled: false,
          lookId: 'fijo',
        }),
      ),
    );
  });
});
