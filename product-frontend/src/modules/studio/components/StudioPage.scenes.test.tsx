import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { FALLBACK_CARDS } from '../hooks/useStyleCards';
import {
  emptyProgress,
  get,
  openStage,
  post,
  queuedJob,
  renderPage,
  resetStudioMocks,
  studioProject,
} from './studioPageTestFixtures';

describe('StudioPage — escenas', () => {
  beforeEach(() => {
    resetStudioMocks();
  });

  it('genera el fondo de la escena con su texto', async () => {
    const user = userEvent.setup();
    const faro = {
      id: 8,
      kind: 'IMAGE',
      name: 'faro.png',
      mimeType: 'image/png',
      byteSize: 70,
      createdAt: '2026-11-04T00:00:00.000Z',
      url: '/backend/assets/8/content',
    };
    post.mockImplementation((path: string) => {
      if (path === '/studio/projects/proj-1/scene-images') {
        return Promise.resolve({ assets: [faro], failedCount: 0 });
      }
      return Promise.resolve(queuedJob);
    });
    get.mockImplementation((path: string) => {
      if (path === '/studio/projects/proj-1') {
        return Promise.resolve({ project: { ...studioProject, id: 'proj-1' }, progress: emptyProgress });
      }
      if (path === '/assets') return Promise.resolve([faro]);
      if (path === '/styles/cards') return Promise.resolve(FALLBACK_CARDS);
      if (typeof path === 'string' && path.includes('/stages')) return Promise.resolve(emptyProgress);
      if (typeof path === 'string' && path.includes('/messages')) return Promise.resolve([]);
      return Promise.resolve(null);
    });
    renderPage({ projectId: 'proj-1' });

    await waitFor(() => expect(get).toHaveBeenCalledWith('/studio/projects/proj-1'));
    await openStage(user, 'Guion');
    await user.type(screen.getByLabelText('Guion'), 'Un faro al amanecer');
    await openStage(user, 'Escenas');
    await user.click(screen.getByRole('button', { name: 'Dividir guion en escenas' }));
    await user.click(screen.getByRole('tab', { name: 'Imagen' }));
    await user.click(screen.getByRole('button', { name: 'Generar imagen' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Elegir de la biblioteca')).toHaveValue('8'),
    );
    await user.click(screen.getByRole('button', { name: 'Generar video' }));

    expect(post).toHaveBeenCalledWith(
      '/studio/projects/proj-1/scene-images',
      expect.objectContaining({ text: 'Un faro al amanecer', count: 1 }),
      expect.anything(),
    );
    expect(post).toHaveBeenCalledWith(
      '/render-jobs',
      expect.objectContaining({
        scenes: [expect.objectContaining({ backgroundId: 8 })],
      }),
    );
  });
});
