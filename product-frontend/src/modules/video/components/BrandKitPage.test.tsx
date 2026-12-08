import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BrandKit } from '../api/videos.api';
import BrandKitPage from './BrandKitPage';

const api = vi.hoisted(() => ({ listBrandKits: vi.fn(), deleteBrandKit: vi.fn() }));
vi.mock('../api/videos.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);
vi.mock('@/modules/studio/hooks/useStudioLibrary', () => ({ useStudioAssets: () => ({ data: [], isLoading: false }) }));
vi.mock('./BrandKitStyleFields', () => ({ default: () => null }));

const kit = (id: string, name: string): BrandKit => ({
  id,
  name,
  logoAssetId: null,
  logoPosition: 'top-right',
  logoOpacity: 0.85,
  logoScale: 0.14,
  introAssetId: null,
  outroAssetId: null,
  primaryColor: null,
  accentColor: null,
  fontFamily: null,
  defaultVoiceId: null,
  isDefault: false,
  videoCount: 0,
  updatedAt: '2026-11-12T10:00:00.000Z',
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BrandKitPage />
    </QueryClientProvider>,
  );

describe('BrandKitPage library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.listBrandKits.mockResolvedValue([kit('k1', 'Canal ciencia'), kit('k2', 'Cliente')]);
    folders.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Clientes', parentId: null, itemCount: 1 }],
      placements: { k2: 'f1' },
    });
  });

  it('shows only the kits of the selected folder and duplicates one', async () => {
    const user = userEvent.setup();
    folders.duplicateLibraryItem.mockResolvedValue({ id: 'k3' });
    renderPage();
    await user.click(await screen.findByRole('button', { name: /^Clientes/ }));
    expect(screen.queryByText('Canal ciencia')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Más acciones: Cliente' }));
    await user.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    await waitFor(() => expect(folders.duplicateLibraryItem).toHaveBeenCalledWith('brand-kits', 'k2'));
  });
});
