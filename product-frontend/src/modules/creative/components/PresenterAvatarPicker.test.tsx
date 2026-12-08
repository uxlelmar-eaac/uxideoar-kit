import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Avatar, AvatarShot } from '@/modules/avatars/api/avatars.api';
import PresenterAvatarPicker, { portraitShotOf } from './PresenterAvatarPicker';

const api = vi.hoisted(() => ({ portraitFromAvatarShot: vi.fn() }));
vi.mock('../api/creative.api', () => api);
const avatarsApi = vi.hoisted(() => ({ listAvatars: vi.fn() }));
vi.mock('@/modules/avatars/api/avatars.api', () => avatarsApi);

const shot = (id: string, slot: string, status = 'approved'): AvatarShot =>
  ({ id, slot, status, hasImage: true }) as unknown as AvatarShot;
const avatar = (overrides: Partial<Avatar>): Avatar =>
  ({
    id: 'a1',
    name: 'Ana',
    coverShotId: null,
    anchorShotId: null,
    shots: [],
    ...overrides,
  }) as unknown as Avatar;

const renderPicker = (onPicked = vi.fn()) => {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <PresenterAvatarPicker id="new" onPicked={onPicked} />
    </QueryClientProvider>,
  );
  return onPicked;
};

describe('portraitShotOf', () => {
  it('prefers the cover, then the anchor, skipping mouth and unapproved shots', () => {
    const shots = [
      shot('m', 'mouth_a'),
      shot('r', 'smile', 'review'),
      shot('s', 'smile'),
      shot('f', 'front'),
    ];
    expect(portraitShotOf(avatar({ shots, coverShotId: 'f', anchorShotId: 's' }))?.id).toBe('f');
    expect(portraitShotOf(avatar({ shots, anchorShotId: 'f' }))?.id).toBe('f');
    expect(portraitShotOf(avatar({ shots }))?.id).toBe('s');
    expect(portraitShotOf(avatar({ shots: [shot('m', 'mouth_a')] }))).toBeNull();
  });
});

describe('PresenterAvatarPicker', () => {
  beforeEach(() => vi.clearAllMocks());

  it('puts the picked avatar as the portrait', async () => {
    avatarsApi.listAvatars.mockResolvedValue([
      avatar({ id: 'a1', name: 'Ana', shots: [shot('s1', 'front')] }),
      avatar({ id: 'a2', name: 'Sin tomas', shots: [] }),
    ]);
    api.portraitFromAvatarShot.mockResolvedValue({ id: 42, name: 'ana.png' });
    const onPicked = renderPicker();
    await screen.findByRole('option', { name: 'Ana' });
    expect(screen.queryByRole('option', { name: 'Sin tomas' })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Usar un avatar ya creado'), 'a1');
    await waitFor(() => expect(onPicked).toHaveBeenCalledWith(42));
    expect(api.portraitFromAvatarShot).toHaveBeenCalledWith('a1', 's1');
    expect(screen.getByRole('status')).toHaveTextContent('Ana');
  });

  it('links to Avatares when there is no avatar to use', async () => {
    avatarsApi.listAvatars.mockResolvedValue([]);
    renderPicker();
    expect(await screen.findByRole('link', { name: 'Ir a Avatares' })).toHaveAttribute(
      'href',
      '/app/avatares',
    );
  });
});
