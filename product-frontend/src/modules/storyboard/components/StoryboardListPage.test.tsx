import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoryboardSummary } from '../api/storyboards.api';
import { StoryboardListPage } from './StoryboardListPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/app/studio/escenas' }));

const api = vi.hoisted(() => ({
  listStoryboards: vi.fn(),
  createStoryboard: vi.fn(),
  deleteStoryboard: vi.fn(),
  syncStoryboardScript: vi.fn(),
}));
vi.mock('../api/storyboards.api', () => api);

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
vi.mock('@/modules/audio/hooks/useAudioTrack', () => ({ useAudioTrackList: () => ({ data: [], isSuccess: true }) }));
vi.mock('@/modules/studio/hooks/useStudioLibrary', () => ({ useStudioAssets: () => ({ data: [], isLoading: false }) }));
vi.mock('@/modules/studio/api/studio-projects.api', () => ({ listStudioProjects: vi.fn().mockResolvedValue([]) }));

const board = (overrides: Partial<StoryboardSummary> = {}): StoryboardSummary => ({
  id: 'b1',
  title: 'Escenas ajolote',
  formatId: 'vertical',
  visualStyleId: null,
  lookId: null,
  sceneCount: 4,
  illustratedCount: 4,
  coverUrl: null,
  script: { id: 's1', title: 'Ajolotes' },
  audioTrack: null,
  projectCount: 0,
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
  ...overrides,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <StoryboardListPage />
    </QueryClientProvider>,
  );

describe('StoryboardListPage library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    folders.listLibraryFolders.mockResolvedValue({ folders: [], placements: {} });
  });

  it('syncs scenes with the script, duplicates and renames a storyboard', async () => {
    const user = userEvent.setup();
    api.listStoryboards.mockResolvedValue([board()]);
    api.syncStoryboardScript.mockResolvedValue({});
    folders.duplicateLibraryItem.mockResolvedValue({ id: 'b2' });
    folders.updateLibraryItem.mockResolvedValue({ id: 'b1' });
    renderPage();
    const menu = () => screen.getByRole('button', { name: 'Más acciones: Escenas ajolote' });
    await screen.findByRole('button', { name: 'Más acciones: Escenas ajolote' });

    await user.click(menu());
    await user.click(screen.getByRole('menuitem', { name: 'Actualizar desde el guion' }));
    await waitFor(() => expect(api.syncStoryboardScript).toHaveBeenCalledWith('b1'));

    await user.click(menu());
    await user.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    await waitFor(() => expect(folders.duplicateLibraryItem).toHaveBeenCalledWith('storyboards', 'b1'));

    await user.click(menu());
    await user.click(screen.getByRole('menuitem', { name: 'Renombrar' }));
    const name = screen.getByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Escenas finales');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(folders.updateLibraryItem).toHaveBeenCalledWith('storyboards', 'b1', { title: 'Escenas finales' }),
    );
  });
});
