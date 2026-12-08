import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as assetsApi from '@/modules/assets/api/assets.api';
import * as sceneCards from '../../lib/sceneCards';
import SceneMaker from './SceneMaker';

vi.mock('@/modules/assets/api/assets.api', async importOriginal => ({
  ...(await importOriginal<typeof assetsApi>()),
  uploadAsset: vi.fn(),
}));
vi.mock('../../lib/sceneCards', async importOriginal => ({
  ...(await importOriginal<typeof sceneCards>()),
  sceneCardFile: vi.fn(),
}));

const asset = (id: number, kind = 'IMAGE') => ({
  id,
  kind,
  name: `a-${id}`,
  mimeType: kind === 'VIDEO' ? 'video/mp4' : 'image/png',
  byteSize: 1,
  createdAt: '2026-11-13T00:00:00Z',
  url: `/backend/assets/${id}/content`,
});

function renderMaker(onCreated = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SceneMaker height={1920} onCreated={onCreated} width={1080} />
    </QueryClientProvider>,
  );
  return onCreated;
}

describe('SceneMaker', () => {
  beforeEach(() => vi.clearAllMocks());

  it('paints a text card at the video size and sets it on the selected scene', async () => {
    const card = new File(['png'], 'tarjeta-de-texto.png', { type: 'image/png' });
    vi.mocked(sceneCards.sceneCardFile).mockResolvedValue(card);
    vi.mocked(assetsApi.uploadAsset).mockResolvedValue(asset(11));
    const user = userEvent.setup();
    const onCreated = renderMaker();

    await user.type(screen.getByLabelText('Texto o cita'), 'Hazlo hoy');
    await user.click(screen.getByRole('button', { name: 'Crear escena' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(11));
    expect(sceneCards.sceneCardFile).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'text', text: 'Hazlo hoy' }),
      1080,
      1920,
    );
    expect(vi.mocked(assetsApi.uploadAsset).mock.calls[0][0]).toBe(card);
  });

  it('makes a colour background without any text', async () => {
    vi.mocked(sceneCards.sceneCardFile).mockResolvedValue(new File(['png'], 'fondo.png', { type: 'image/png' }));
    vi.mocked(assetsApi.uploadAsset).mockResolvedValue(asset(12));
    const user = userEvent.setup();
    const onCreated = renderMaker();

    await user.click(screen.getByRole('radio', { name: 'Color o degradado' }));
    await user.click(screen.getByRole('button', { name: 'Crear escena' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(12));
    expect(vi.mocked(sceneCards.sceneCardFile).mock.calls[0][0]).toMatchObject({ kind: 'color' });
  });

  it('uploads a short clip as is', async () => {
    vi.mocked(assetsApi.uploadAsset).mockResolvedValue(asset(13, 'VIDEO'));
    const user = userEvent.setup();
    const onCreated = renderMaker();

    await user.click(screen.getByRole('radio', { name: 'Clip corto' }));
    const clip = new File(['mp4'], 'toma.mp4', { type: 'video/mp4' });
    await user.upload(screen.getByLabelText(/Archivo de video/), clip);
    await user.click(screen.getByRole('button', { name: 'Crear escena' }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(13));
    expect(sceneCards.sceneCardFile).not.toHaveBeenCalled();
    expect(vi.mocked(assetsApi.uploadAsset).mock.calls[0][0]).toBe(clip);
  });
});
