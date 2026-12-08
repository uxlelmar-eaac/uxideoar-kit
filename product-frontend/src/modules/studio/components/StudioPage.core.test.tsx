import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { FALLBACK_CARDS } from '../hooks/useStyleCards';
import {
  emptyProgress,
  failedJob,
  get,
  mockGet,
  openStage,
  post,
  queuedJob,
  renderPage,
  resetStudioMocks,
  studioProject,
  succeededJob,
} from './studioPageTestFixtures';

describe('StudioPage — core flow', () => {
  beforeEach(() => {
    resetStudioMocks();
  });

  it('no deja generar sin tema ni guion', async () => {
    renderPage();
    expect(screen.getByRole('button', { name: 'Generar video' })).toBeDisabled();
  });

  it('permite generar con un tema de al menos tres caracteres', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.type(screen.getByLabelText('Tema'), 'abc');
    expect(screen.getByRole('button', { name: 'Generar video' })).toBeEnabled();
  });

  it('pide el guion al motor a partir de un tema y lo deja escrito', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Tema'), 'cómo ahorrar agua');
    await openStage(user, 'Guion');
    await user.click(screen.getByRole('button', { name: 'Generar guion' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Guion')).toHaveValue('Guion generado por el motor.'),
    );
    expect(post).toHaveBeenCalledWith(
      '/studio/projects/proj-1/research',
      expect.objectContaining({ content: 'cómo ahorrar agua' }),
    );
    expect(post).toHaveBeenCalledWith(
      '/render-jobs/scripts',
      expect.objectContaining({
        topic: 'cómo ahorrar agua',
        research: expect.stringContaining('# Sources'),
        tone: 'didactico',
        durationSeconds: 45,
        styleId: 'explicativo',
      }),
      { timeoutMs: expect.any(Number) },
    );
  });

  it('avisa cuando el usuario no tiene un proveedor de IA conectado', async () => {
    const user = userEvent.setup();
    post.mockImplementation(async (path: string) => {
      if (path === '/studio/projects') {
        return { ...studioProject, id: 'proj-1' };
      }
      if (typeof path === 'string' && path.endsWith('/research')) {
        return {
          readyKey: 'research.md',
          markdown: '# Sources\nTema: arte\nTexto:\narte',
          urls: [],
        };
      }
      if (path === '/render-jobs/scripts') {
        throw new Error(
          'Conecta un proveedor en Conexiones de IA para que el estudio pueda redactar.',
        );
      }
      return queuedJob;
    });
    renderPage();

    await user.type(screen.getByLabelText('Tema'), 'arte');
    await openStage(user, 'Guion');
    await user.click(screen.getByRole('button', { name: 'Generar guion' }));

    expect(await screen.findByText(/Conecta un proveedor en Conexiones de IA/)).toBeInTheDocument();
  });

  it('en un clic: tema → borrador → trabajo de render', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Tema'), 'cómo ahorrar agua');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/studio/projects/proj-1/research',
        expect.objectContaining({ content: 'cómo ahorrar agua' }),
      ),
    );
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/render-jobs',
        expect.objectContaining({
          scriptText: 'Guion generado por el motor.',
          templateId: 'explainer-horizontal',
          styleId: 'explicativo',
        }),
      ),
    );
  });

  it('divide el guion en escenas y las manda al backend', async () => {
    const user = userEvent.setup();
    post.mockResolvedValueOnce(queuedJob);
    renderPage();

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Primera idea.\n\nSegunda idea.');
    await openStage(user, 'Escenas');
    await user.click(screen.getByRole('button', { name: 'Dividir guion en escenas' }));

    const list = screen.getByRole('region', { name: 'Escenas' });
    expect(within(list).getByText('Primera idea.')).toBeInTheDocument();
    expect(within(list).getByText('Segunda idea.')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Primera idea.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        scriptText: 'Primera idea.\n\nSegunda idea.',
        scenes: [{ text: 'Primera idea.' }, { text: 'Segunda idea.' }],
      }),
    );
  });

  it('reparte el trabajo en etapas y deja los formatos en Video', async () => {
    const user = userEvent.setup();
    renderPage();

    const stages = screen.getByRole('navigation', { name: 'Etapas del proyecto' });
    for (const label of ['Investigación', 'Guion', 'Voz y música', 'Escenas', 'Video']) {
      expect(stages).toHaveTextContent(label);
    }
    expect(stages).not.toHaveTextContent('Entrega');
    expect(screen.queryByRole('button', { name: 'Avanzado' })).not.toBeInTheDocument();

    await openStage(user, 'Investigación');
    expect(screen.getByRole('group', { name: 'Fuente del guion' })).toBeInTheDocument();
    await openStage(user, 'Guion');
    expect(screen.getByText('Borrador rápido')).toBeInTheDocument();

    await openStage(user, 'Video');
    expect(screen.getByText('Esto es lo que lleva el video')).toBeInTheDocument();
    const formats = screen.getByRole('navigation', { name: 'Formatos' });
    expect(formats).toHaveTextContent('TikTok');
    expect(formats).toHaveTextContent('YouTube');
    expect(formats).toHaveTextContent('Facebook');
  });

  it('TikTok manda vertical-reel y muestra el video', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(succeededJob);
    renderPage();

    await openStage(user, 'Video');
    await user.click(
      within(screen.getByRole('navigation', { name: 'Formatos' })).getByRole('button', {
        name: /TikTok/,
      }),
    );
    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        templateId: 'vertical-reel',
        scriptText: 'Un guion corto.',
        voiceEnabled: true,
        voiceId: 'es-MX-JorgeNeural',
        styleId: 'explicativo',
      }),
    );

    const element = await waitFor(() => {
      const video = document.querySelector('video');
      if (!video) {
        throw new Error('the player did not appear');
      }
      return video;
    });
    expect(element.getAttribute('src')).toBe(
      '/backend/render-jobs/job-1/artifacts/VIDEO',
    );
  });

  it('envía la voz encendida por omisión y permite apagarla', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    renderPage();

    await openStage(user, 'Voz y música');
    const voice = screen.getByLabelText('Narrar con voz');
    expect(voice).toBeChecked();
    await user.click(voice);

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        templateId: 'explainer-horizontal',
        scriptText: 'Un guion corto.',
        voiceEnabled: false,
        styleId: 'explicativo',
      }),
    );
  });

  it('muestra el motivo cuando el trabajo falla', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue(queuedJob);
    mockGet(failedJob);
    renderPage();

    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un guion corto.');
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(await screen.findByText('ffmpeg exited with code 1')).toBeInTheDocument();
  });

  it('al llegar desde el arranque abre el proyecto y genera el video solo', async () => {
    get.mockImplementation((path: string) => {
      if (path === '/studio/projects/proj-1') {
        return Promise.resolve({
          project: { ...studioProject, brief: 'cómo ahorrar agua' },
          progress: emptyProgress,
        });
      }
      if (path === '/assets') return Promise.resolve([]);
      if (path === '/styles/cards') return Promise.resolve(FALLBACK_CARDS);
      if (typeof path === 'string' && path.includes('/stages')) return Promise.resolve(emptyProgress);
      if (typeof path === 'string' && path.includes('/messages')) return Promise.resolve([]);
      return Promise.resolve(null);
    });
    renderPage({ projectId: 'proj-1', autoStart: true });

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/studio/projects/proj-1/research',
        expect.objectContaining({ content: 'cómo ahorrar agua' }),
      ),
    );
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        '/render-jobs',
        expect.objectContaining({ scriptText: 'Guion generado por el motor.', studioProjectId: 'proj-1' }),
      ),
    );
    expect(post).not.toHaveBeenCalledWith('/studio/projects', expect.anything());
  });
});
