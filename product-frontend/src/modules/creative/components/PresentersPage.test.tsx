import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Presenter } from '../api/creative.api';
import PresentersPage from './PresentersPage';

const api = vi.hoisted(() => ({
  listPresenters: vi.fn(),
  deletePresenter: vi.fn(),
  getPresenterCapabilities: vi.fn(),
}));
vi.mock('../api/creative.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);
vi.mock('@/modules/voices/hooks/useNarrationVoices', () => ({ useNarrationVoices: () => ({ labelOf: () => 'Voz local' }) }));
vi.mock('./PresenterForm', () => ({ default: () => null }));

const presenter = (id: string, name: string): Presenter => ({
  id,
  name,
  voiceProvider: 'edge',
  voiceId: 'es-MX',
  portraitAssetId: null,
  consentAt: null,
  updatedAt: '2026-11-12T10:00:00.000Z',
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PresentersPage />
    </QueryClientProvider>,
  );

describe('PresentersPage library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.getPresenterCapabilities.mockResolvedValue({ gpuAvatar: false });
    api.listPresenters.mockResolvedValue([presenter('p1', 'Ana'), presenter('p2', 'Luis')]);
    folders.listLibraryFolders.mockResolvedValue({ folders: [], placements: {} });
  });

  it('asks before deleting a presenter', async () => {
    const user = userEvent.setup();
    api.deletePresenter.mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Ana' }));
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    expect(api.deletePresenter).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog', { name: 'Eliminar presentador' })).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deletePresenter).toHaveBeenCalledWith('p1'));
  });

  it('renames a presenter from the menu', async () => {
    const user = userEvent.setup();
    folders.updateLibraryItem.mockResolvedValue({ id: 'p2' });
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Luis' }));
    await user.click(screen.getByRole('menuitem', { name: 'Renombrar' }));
    const name = screen.getByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Luis M.');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(folders.updateLibraryItem).toHaveBeenCalledWith('presenters', 'p2', { title: 'Luis M.' }));
  });
});
