import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Avatar } from '../api/avatars.api';
import AvatarsPage from './AvatarsPage';

const api = vi.hoisted(() => ({
  listAvatars: vi.fn(),
  deleteAvatar: vi.fn(),
  duplicateAvatar: vi.fn(),
  updateAvatar: vi.fn(),
  avatarShotUrl: (id: string, shot: string) => `/backend/avatars/${id}/shots/${shot}/image`,
}));
vi.mock('../api/avatars.api', () => api);
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('./AvatarCreateDialog', () => ({ default: () => null }));

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);

const avatar = (id: string, name: string): Avatar =>
  ({
    id,
    name,
    status: 'ready',
    coverShotId: 's1',
    coverVersion: null,
    costUsd: 0.5,
    counts: { total: 7, approved: 7, review: 0, generating: 0, failed: 0 },
    shots: [],
  }) as unknown as Avatar;

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AvatarsPage />
    </QueryClientProvider>,
  );

describe('AvatarsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.listAvatars.mockResolvedValue([avatar('a1', 'Luna'), avatar('a2', 'Sol')]);
    folders.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Canal', parentId: null, itemCount: 1 }],
      placements: { a2: 'f1' },
    });
  });

  it('files avatars in folders and duplicates through the avatars API, not the library', async () => {
    const user = userEvent.setup();
    api.duplicateAvatar.mockResolvedValue(avatar('a3', 'Sol (copia)'));
    renderPage();
    await user.click(await screen.findByRole('button', { name: /^Canal/ }));
    expect(screen.queryByText('Luna')).toBeNull();
    expect(screen.getByText('7/7 tomas · USD 0.50')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Más acciones: Sol' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    await waitFor(() => expect(api.duplicateAvatar).toHaveBeenCalledWith('a2'));
    expect(folders.duplicateLibraryItem).not.toHaveBeenCalled();
  });

  it('archives from the menu', async () => {
    const user = userEvent.setup();
    api.updateAvatar.mockResolvedValue(avatar('a1', 'Luna'));
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Luna' }));
    await user.click(screen.getByRole('menuitem', { name: 'Archivar' }));
    await waitFor(() => expect(api.updateAvatar).toHaveBeenCalledWith('a1', { archived: true }));
  });
});
