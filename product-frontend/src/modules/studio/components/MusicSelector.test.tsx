import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';

const post = vi.fn();
const get = vi.fn();

vi.mock('@/common/api/HttpClient', () => ({
  httpClient: {
    post: (...args: unknown[]) => post(...args),
    get: (...args: unknown[]) => get(...args),
  },
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

vi.mock('@/common/config/environment', () => ({
  config: { BACKEND_URL: 'http://api.test:4005' },
}));

import StudioPage from './StudioPage';

const templates = [
  {
    id: 'explainer-horizontal',
    name: 'Explicativo horizontal',
    description: '16:9 para YouTube.',
    frame: {
      width: 1280,
      height: 720,
      background: '0x0f172a',
      textColor: 'white',
      fontSize: 40,
      maxCharsPerLine: 42,
      maxLines: 13,
    },
    voiceRecommended: true,
  },
];

const audioAsset = {
  id: 7,
  kind: 'AUDIO',
  name: 'cancion.mp3',
  mimeType: 'audio/mpeg',
  byteSize: 1024,
  createdAt: '2026-11-03T00:00:00.000Z',
  url: '/backend/assets/7/content',
};

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StudioPage />
    </QueryClientProvider>,
  );
};

const openSoundStage = async () => {
  const user = userEvent.setup();
  const stages = screen.getByRole('navigation', { name: 'Etapas del proyecto' });
  await user.click(within(stages).getByRole('button', { name: /^Voz y m/ }));
};

describe('StudioPage — música de fondo', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    post.mockReset();
    get.mockReset();
    get.mockImplementation((path: string) => {
      if (path === '/render-jobs/templates') {
        return Promise.resolve(templates);
      }
      if (path === '/assets') {
        return Promise.resolve([audioAsset]);
      }
      return Promise.resolve(null);
    });
  });

  it('explica dónde subir música cuando la biblioteca está vacía', async () => {
    get.mockImplementation((path: string) =>
      path === '/render-jobs/templates' ? Promise.resolve(templates) : Promise.resolve([]),
    );

    renderPage();
    await openSoundStage();

    expect(await screen.findByText(/Todavía no hay canciones/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sube una en Biblioteca/i })).toHaveAttribute(
      'href',
      '/app/assets',
    );
  });

  it('ofrece la música de la biblioteca en un selector', async () => {
    renderPage();
    await openSoundStage();

    const selector = await screen.findByLabelText(/Música de fondo/i);
    expect(selector).toBeInTheDocument();
    expect(within(selector).getByRole('option', { name: 'Sin música' })).toBeInTheDocument();
    expect(within(selector).getByRole('option', { name: 'cancion.mp3' })).toBeInTheDocument();
  });
});
