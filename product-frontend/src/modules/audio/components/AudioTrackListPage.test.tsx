import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioTrackSummary } from '../api/audio-tracks.api';
import { AudioTrackListPage } from './AudioTrackListPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/app/studio/voz-y-musica' }));

const api = vi.hoisted(() => ({
  listAudioTracks: vi.fn(),
  createAudioTrack: vi.fn(),
  deleteAudioTrack: vi.fn(),
  syncAudioTrackScript: vi.fn(),
}));
vi.mock('../api/audio-tracks.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);

vi.mock('@/modules/script/hooks/useScript', () => ({ useScriptList: () => ({ data: [], isSuccess: true }) }));
vi.mock('@/modules/studio/hooks/useStudioLibrary', () => ({ useStudioAssets: () => ({ data: [], isLoading: false }) }));
vi.mock('@/modules/studio/components/StudioLibraryPreview', () => ({ StudioAudioList: () => null }));
vi.mock('@/modules/studio/api/studio-projects.api', () => ({ listStudioProjects: vi.fn().mockResolvedValue([]) }));

const track = (overrides: Partial<AudioTrackSummary> = {}): AudioTrackSummary => ({
  id: 'a1',
  title: 'Narración ajolote',
  status: 'READY',
  engine: 'edge',
  script: { id: 's1', title: 'Ajolotes' },
  blockCount: 3,
  narratedCount: 3,
  lengthMs: 42_000,
  hasMusic: true,
  effectCount: 0,
  projectCount: 0,
  previewUrl: null,
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
  ...overrides,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AudioTrackListPage />
    </QueryClientProvider>,
  );

describe('AudioTrackListPage library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    folders.listLibraryFolders.mockResolvedValue({ folders: [], placements: {} });
  });

  it('updates a track from its script and deletes it after confirming', async () => {
    const user = userEvent.setup();
    api.listAudioTracks.mockResolvedValue([track()]);
    api.syncAudioTrackScript.mockResolvedValue({});
    api.deleteAudioTrack.mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Narración ajolote' }));
    await user.click(screen.getByRole('menuitem', { name: 'Actualizar desde el guion' }));
    await waitFor(() => expect(api.syncAudioTrackScript).toHaveBeenCalledWith('a1'));

    await user.click(screen.getByRole('button', { name: 'Más acciones: Narración ajolote' }));
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Eliminar pista' })).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deleteAudioTrack).toHaveBeenCalledWith('a1'));
  });

  it('creates a folder for the tracks', async () => {
    const user = userEvent.setup();
    api.listAudioTracks.mockResolvedValue([track()]);
    folders.createLibraryFolder.mockResolvedValue({ id: 'f1', name: 'Podcast', parentId: null, itemCount: 0 });
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Nueva carpeta' }));
    await user.type(screen.getByLabelText('Nombre de la carpeta'), 'Podcast');
    await user.click(screen.getByRole('button', { name: 'Crear' }));
    await waitFor(() =>
      expect(folders.createLibraryFolder).toHaveBeenCalledWith('audio-tracks', { name: 'Podcast', parentId: null }),
    );
  });
});
