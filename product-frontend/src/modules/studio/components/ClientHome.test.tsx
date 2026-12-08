import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProject } from '../api/studio-projects.api';
import ClientHome from './ClientHome';

const api = vi.hoisted(() => ({
  listStudioProjects: vi.fn(),
  listArchivedStudioProjects: vi.fn(),
  updateStudioProject: vi.fn(),
  deleteStudioProject: vi.fn(),
}));
vi.mock('../api/studio-projects.api', () => api);

const project = (id: string, title: string, status = 'ACTIVE'): StudioProject =>
  ({
    id,
    title,
    status,
    styleId: 's',
    slug: id,
    formatId: 'f',
    brief: null,
    researchId: null,
    workspacePath: '',
    createdAt: '2026-11-13T10:00:00.000Z',
    updatedAt: '2026-11-13T10:00:00.000Z',
  }) as StudioProject;

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ClientHome />
    </QueryClientProvider>,
  );

describe('ClientHome project management', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listStudioProjects.mockResolvedValue([project('p1', 'Ajolote'), project('p2', 'Abraham')]);
    api.listArchivedStudioProjects.mockResolvedValue([project('p3', 'Viejo', 'ARCHIVED')]);
    api.updateStudioProject.mockResolvedValue({});
    api.deleteStudioProject.mockResolvedValue({ id: 'p2' });
  });

  it('renames, archives and deletes a project from its menu', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Más acciones: Ajolote' }));
    await user.click(screen.getByRole('menuitem', { name: 'Renombrar' }));
    const rename = screen.getByRole('dialog', { name: 'Renombrar proyecto' });
    const input = within(rename).getByRole('textbox');
    await user.clear(input);
    await user.type(input, 'Ajolote 2');
    await user.click(within(rename).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => expect(api.updateStudioProject).toHaveBeenCalledWith('p1', { title: 'Ajolote 2' }));

    await user.click(screen.getByRole('button', { name: 'Más acciones: Ajolote' }));
    await user.click(screen.getByRole('menuitem', { name: 'Archivar' }));
    await waitFor(() => expect(api.updateStudioProject).toHaveBeenCalledWith('p1', { status: 'ARCHIVED' }));

    await user.click(screen.getByRole('button', { name: 'Más acciones: Abraham' }));
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Eliminar proyecto' })).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deleteStudioProject).toHaveBeenCalledWith('p2'));
  });

  it('lists archived projects and restores one', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Archivados' }));
    await user.click(await screen.findByRole('button', { name: 'Más acciones: Viejo' }));
    expect(screen.queryByRole('menuitem', { name: 'Renombrar' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: 'Restaurar' }));
    await waitFor(() => expect(api.updateStudioProject).toHaveBeenCalledWith('p3', { status: 'ACTIVE' }));
  });
});
