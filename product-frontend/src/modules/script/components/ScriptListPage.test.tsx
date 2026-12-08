import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScriptSummary } from '../api/scripts.api';
import { ScriptListPage } from './ScriptListPage';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  usePathname: () => '/app/studio/guion',
}));

const api = vi.hoisted(() => ({
  listScripts: vi.fn(),
  createScript: vi.fn(),
  importProjectScript: vi.fn(),
  deleteScript: vi.fn(),
  reviewScriptWithAi: vi.fn(),
}));
vi.mock('../api/scripts.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);

const research = vi.hoisted(() => ({ listResearch: vi.fn() }));
vi.mock('@/modules/research/api/research.api', () => research);

const projects = vi.hoisted(() => ({
  listStudioProjects: vi.fn(),
  getProjectArtifactOrNull: vi.fn(),
}));
vi.mock('@/modules/studio/api/studio-projects.api', () => projects);

const summary = (overrides: Partial<ScriptSummary> = {}): ScriptSummary => ({
  id: 'sc1',
  title: 'Ajolotes',
  status: 'READY',
  research: { id: 'r1', title: 'Regeneración' },
  tone: 'didactico',
  durationSeconds: 45,
  wordCount: 110,
  estimatedSeconds: 44,
  excerpt: '¿Sabías?',
  projectCount: 1,
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
  ...overrides,
});

const renderPage = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <ScriptListPage />
    </QueryClientProvider>,
  );

describe('ScriptListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    research.listResearch.mockResolvedValue([
      { id: 'r1', title: 'Regeneración', status: 'READY' },
      { id: 'r2', title: 'A medias', status: 'RUNNING' },
    ]);
    projects.listStudioProjects.mockResolvedValue([]);
    window.sessionStorage.clear();
    folders.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Serie', parentId: null, itemCount: 0 }],
      placements: {},
    });
  });

  it('lists the scripts with their research and videos', async () => {
    api.listScripts.mockResolvedValue([summary()]);
    renderPage();
    const row = await screen.findByRole('link', { name: /Ajolotes/ });
    expect(row).toHaveAttribute('href', '/app/studio/guion/sc1');
    expect(row).toHaveTextContent('De «Regeneración»');
    expect(row).toHaveTextContent('En 1 video');
  });

  it('starts a script from a ready research and opens it', async () => {
    const user = userEvent.setup();
    api.listScripts.mockResolvedValue([]);
    api.createScript.mockResolvedValue({ id: 'sc9', projects: [] });
    renderPage();
    const select = screen.getByLabelText('Desde la investigación');
    await screen.findByRole('option', { name: 'Regeneración' });
    expect(screen.queryByRole('option', { name: 'A medias' })).toBeNull();
    await user.selectOptions(select, 'r1');
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    expect(api.createScript.mock.calls[0][0]).toEqual({ title: undefined, researchId: 'r1' });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/app/studio/guion/sc9'));
  });

  it('asks for a topic when there is no research', async () => {
    const user = userEvent.setup();
    api.listScripts.mockResolvedValue([]);
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    expect(screen.getByText('Escribe un tema o elige una investigación.')).toHaveAttribute(
      'role',
      'alert',
    );
    expect(api.createScript).not.toHaveBeenCalled();
  });

  it('imports a script written inside a video', async () => {
    const user = userEvent.setup();
    api.listScripts.mockResolvedValue([]);
    projects.listStudioProjects.mockResolvedValue([
      { id: 'p1', title: 'Video viejo', scriptId: null, updatedAt: '2026-11-01T00:00:00.000Z' },
      { id: 'p2', title: 'Ya ligado', scriptId: 'sc1', updatedAt: '2026-11-01T00:00:00.000Z' },
    ]);
    projects.getProjectArtifactOrNull.mockResolvedValue({ textContent: 'Gancho.\n\nCierre.' });
    api.importProjectScript.mockResolvedValue({ id: 'sc5' });
    renderPage();
    await user.click(screen.getByRole('button', { name: /En tus proyectos/ }));
    await user.click(await screen.findByRole('button', { name: 'Importar' }));
    expect(screen.queryByText('Ya ligado')).toBeNull();
    expect(api.importProjectScript.mock.calls[0][0]).toBe('p1');
    await waitFor(() => expect(push).toHaveBeenCalledWith('/app/studio/guion/sc5'));
  });

  it('moves a script to a folder and reviews it with AI', async () => {
    const user = userEvent.setup();
    api.listScripts.mockResolvedValue([summary()]);
    api.reviewScriptWithAi.mockResolvedValue({});
    folders.updateLibraryItem.mockResolvedValue({ id: 'sc1', folderId: 'f1' });
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Ajolotes' }));
    await user.click(screen.getByRole('menuitem', { name: 'Mover a carpeta' }));
    const dialog = screen.getByRole('dialog', { name: /Mover/ });
    await user.selectOptions(within(dialog).getByLabelText('Carpeta'), 'f1');
    await user.click(within(dialog).getByRole('button', { name: 'Mover' }));
    await waitFor(() =>
      expect(folders.updateLibraryItem).toHaveBeenCalledWith('scripts', 'sc1', { folderId: 'f1' }),
    );
    await user.click(screen.getByRole('button', { name: 'Más acciones: Ajolotes' }));
    await user.click(screen.getByRole('menuitem', { name: /Mejorar con IA/ }));
    await waitFor(() => expect(api.reviewScriptWithAi).toHaveBeenCalledWith('sc1'));
  });

  it('keeps «Mejorar con IA» off for a script with nothing written yet', async () => {
    const user = userEvent.setup();
    api.listScripts.mockResolvedValue([summary({ status: 'DRAFT', wordCount: 0, excerpt: '' })]);
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Ajolotes' }));
    expect(screen.getByRole('menuitem', { name: /Mejorar con IA/ })).toBeDisabled();
  });
});
