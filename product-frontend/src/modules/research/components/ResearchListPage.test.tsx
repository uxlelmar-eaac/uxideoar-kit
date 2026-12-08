import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResearchDetail, ResearchSummary } from '../api/research.api';
import { ResearchListPage } from './ResearchListPage';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }), usePathname: () => '/app/studio/investigacion' }));

const api = vi.hoisted(() => ({
  listResearch: vi.fn(),
  createResearch: vi.fn(),
  importProjectResearch: vi.fn(),
  deleteResearch: vi.fn(),
  runResearch: vi.fn(),
  factCheckResearch: vi.fn(),
}));
vi.mock('../api/research.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);

const library = vi.hoisted(() => ({ loadResearchLibrary: vi.fn() }));
vi.mock('@/modules/studio/hooks/useResearchLibrary', () => ({
  useResearchLibrary: (_exclude: string | null, enabled: boolean) => ({
    isLoading: false,
    data: enabled ? (library.loadResearchLibrary() as unknown[]) : undefined,
  }),
}));

const summary = (overrides: Partial<ResearchSummary>): ResearchSummary => ({
  id: 'r1',
  title: 'Ajolotes',
  question: '¿Por qué regeneran?',
  status: 'READY',
  sourceCount: 3,
  projectCount: 1,
  engine: 'extractive',
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
  ...overrides,
});

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ResearchListPage />
    </QueryClientProvider>,
  );

describe('ResearchListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    library.loadResearchLibrary.mockReturnValue([]);
    window.sessionStorage.clear();
    folders.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Ciencia', parentId: null, itemCount: 1 }],
      placements: { r2: 'f1' },
    });
  });

  it('lists the research with its status and links to the workshop', async () => {
    api.listResearch.mockResolvedValue([summary({})]);
    renderPage();
    const row = await screen.findByRole('link', { name: /Ajolotes/ });
    expect(row).toHaveAttribute('href', '/app/studio/investigacion/r1');
    expect(row).toHaveTextContent('Lista · 3 fuentes · 1 video');
  });

  it('creates a research from the question and opens it', async () => {
    const user = userEvent.setup();
    api.listResearch.mockResolvedValue([]);
    api.createResearch.mockResolvedValue({ ...summary({ id: 'new' }), sources: [] } as unknown as ResearchDetail);
    renderPage();
    expect(await screen.findByText('Empieza con una pregunta')).toBeInTheDocument();
    await user.type(screen.getByLabelText('¿Qué quieres investigar?'), 'Volcanes de lodo');
    await user.click(screen.getByRole('button', { name: 'Empezar' }));
    expect(api.createResearch).toHaveBeenCalledWith({ question: 'Volcanes de lodo' }, expect.anything());
    expect(push).toHaveBeenCalledWith('/app/studio/investigacion/new');
  });

  it('imports research written inside a project', async () => {
    const user = userEvent.setup();
    api.listResearch.mockResolvedValue([]);
    api.importProjectResearch.mockResolvedValue({ id: 'imported' });
    library.loadResearchLibrary.mockReturnValue([
      { projectId: 'p1', projectTitle: 'Video viejo', readyKey: 'research.md', markdown: '# x', updatedAt: '2026-11-01T00:00:00.000Z' },
    ]);
    renderPage();
    await user.click(screen.getByRole('button', { name: /En tus proyectos/ }));
    await user.click(screen.getByRole('button', { name: 'Importar' }));
    expect(api.importProjectResearch).toHaveBeenCalledWith('p1', expect.anything());
    expect(push).toHaveBeenCalledWith('/app/studio/investigacion/imported');
  });

  it('files research in folders and deletes one after confirming', async () => {
    const user = userEvent.setup();
    api.listResearch.mockResolvedValue([summary({}), summary({ id: 'r2', title: 'Volcanes' })]);
    api.deleteResearch.mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: /Ciencia/ }));
    expect(screen.getByRole('link', { name: /Volcanes/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ajolotes/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Todas/ }));
    await user.click(screen.getByRole('button', { name: 'Más acciones: Ajolotes' }));
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    const dialog = screen.getByRole('dialog', { name: 'Eliminar investigación' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deleteResearch).toHaveBeenCalledWith('r1'));
  });

  it('updates a research by reading its sources again', async () => {
    const user = userEvent.setup();
    api.listResearch.mockResolvedValue([summary({})]);
    api.runResearch.mockResolvedValue({});
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Ajolotes' }));
    await user.click(screen.getByRole('menuitem', { name: /Actualizar/ }));
    await waitFor(() => expect(api.runResearch).toHaveBeenCalledWith('r1'));
  });
});
