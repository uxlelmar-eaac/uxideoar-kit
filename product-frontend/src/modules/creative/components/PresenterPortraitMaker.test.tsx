import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PresenterPortraitMaker from './PresenterPortraitMaker';

const api = vi.hoisted(() => ({
  generatePresenterPortrait: vi.fn(),
  portraitFromAvatarShot: vi.fn(),
}));
vi.mock('../api/creative.api', () => api);
const avatars = vi.hoisted(() => ({
  listAvatars: vi.fn(),
  avatarShotUrl: (id: string, shot: string) => `/backend/avatars/${id}/shots/${shot}/image`,
}));
vi.mock('@/modules/avatars/api/avatars.api', () => avatars);

const renderMaker = (onPicked = vi.fn()) => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PresenterPortraitMaker onPicked={onPicked} />
    </QueryClientProvider>,
  );
  return onPicked;
};

describe('PresenterPortraitMaker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    avatars.listAvatars.mockResolvedValue([
      {
        id: 'a1',
        name: 'Ana',
        counts: { approved: 2 },
        shots: [
          {
            id: 's1',
            slot: 'smile',
            label: 'Sonrisa',
            status: 'approved',
            hasImage: true,
            updatedAt: '1',
          },
          {
            id: 's2',
            slot: 'mouth_A',
            label: 'Boca A',
            status: 'approved',
            hasImage: true,
            updatedAt: '1',
          },
        ],
      },
    ]);
  });

  it('generates a portrait and hands back the library image', async () => {
    api.generatePresenterPortrait.mockResolvedValue({
      asset: { id: 42, name: 'p.png' },
      routeId: 'openai',
      costUsd: 0.04,
      transparent: true,
    });
    const onPicked = renderMaker();

    await userEvent.type(screen.getByLabelText('Cómo es el presentador'), 'Locutora con lentes');
    await userEvent.click(screen.getByRole('button', { name: 'Generar retrato' }));

    await waitFor(() => expect(onPicked).toHaveBeenCalledWith(42));
    expect(api.generatePresenterPortrait).toHaveBeenCalledWith({
      description: 'Locutora con lentes',
    });
    expect(screen.getByRole('status')).toHaveTextContent(/OpenAI/);
  });

  it('copies an approved shot (not the mouths) from an avatar', async () => {
    api.portraitFromAvatarShot.mockResolvedValue({ id: 7, name: 'ana-smile.png' });
    const onPicked = renderMaker();

    await userEvent.click(screen.getByRole('radio', { name: 'Usar toma de un avatar' }));
    expect(await screen.findByRole('button', { name: 'Sonrisa' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Boca A' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Sonrisa' }));

    await waitFor(() => expect(onPicked).toHaveBeenCalledWith(7));
    expect(api.portraitFromAvatarShot).toHaveBeenCalledWith('a1', 's1');
  });
});
