import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/common/api/ApiError';
import { useLibraryView } from '../hooks/useLibrary';
import { LibraryFolderBar } from './LibraryFolderBar';
import { LibraryItemActions } from './LibraryItemActions';

const api = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('../api/library.api', () => api);

const items = [
  { id: 'r1', title: 'Ajolotes' },
  { id: 'r2', title: 'Pulpos' },
];
const remove = vi.fn();
const refresh = vi.fn();

function Harness() {
  const view = useLibraryView('research', items, ['research', 'list']);
  return (
    <div>
      <LibraryFolderBar view={view} />
      <ul>
        {view.visible.map((item) => (
          <li key={item.id}>
            {item.title}
            <LibraryItemActions
              view={view}
              item={item}
              noun="investigación"
              remove={remove}
              extras={[{ label: 'Actualizar', success: 'Actualizada.', run: refresh }]}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

const renderHarness = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Harness />
    </QueryClientProvider>,
  );

const openMenu = async (user: ReturnType<typeof userEvent.setup>, title: string) =>
  user.click(screen.getByRole('button', { name: `Más acciones: ${title}` }));

describe('library folders and item actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    api.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Biología', parentId: null, itemCount: 1 }],
      placements: { r1: 'f1' },
    });
  });

  it('filters by folder and by «Sin carpeta»', async () => {
    const user = userEvent.setup();
    renderHarness();
    await user.click(await screen.findByRole('button', { name: /Biolog/ }));
    expect(screen.getByText('Ajolotes')).toBeInTheDocument();
    expect(screen.queryByText('Pulpos')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Sin carpeta/ }));
    expect(screen.queryByText('Ajolotes')).toBeNull();
    expect(screen.getByText('Pulpos')).toBeInTheDocument();
  });

  it('creates a subfolder inside the selected folder', async () => {
    const user = userEvent.setup();
    api.createLibraryFolder.mockResolvedValue({ id: 'f2', name: 'Anfibios', parentId: 'f1', itemCount: 0 });
    renderHarness();
    await user.click(await screen.findByRole('button', { name: /Biolog/ }));
    await user.click(screen.getByRole('button', { name: 'Nueva subcarpeta' }));
    await user.type(screen.getByLabelText('Nombre de la carpeta'), 'Anfibios');
    await user.click(screen.getByRole('button', { name: 'Crear' }));
    await waitFor(() =>
      expect(api.createLibraryFolder).toHaveBeenCalledWith('research', { name: 'Anfibios', parentId: 'f1' }),
    );
  });

  it('renames, moves and deletes an item only after confirming', async () => {
    const user = userEvent.setup();
    api.updateLibraryItem.mockResolvedValue({ id: 'r2' });
    remove.mockResolvedValue(undefined);
    renderHarness();
    await screen.findByRole('button', { name: /Biolog/ });

    await openMenu(user, 'Pulpos');
    await user.click(screen.getByRole('menuitem', { name: 'Renombrar' }));
    const name = screen.getByLabelText('Nombre');
    await user.clear(name);
    await user.type(name, 'Pulpos gigantes');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(api.updateLibraryItem).toHaveBeenCalledWith('research', 'r2', { title: 'Pulpos gigantes' }),
    );

    await openMenu(user, 'Pulpos');
    await user.click(screen.getByRole('menuitem', { name: 'Mover a carpeta' }));
    await user.selectOptions(screen.getByLabelText('Carpeta'), 'f1');
    await user.click(screen.getByRole('button', { name: 'Mover' }));
    await waitFor(() => expect(api.updateLibraryItem).toHaveBeenCalledWith('research', 'r2', { folderId: 'f1' }));

    await openMenu(user, 'Pulpos');
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    expect(remove).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: 'Eliminar investigación' });
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(remove).toHaveBeenCalledWith('r2'));
  });

  it('duplicates and runs section extras', async () => {
    const user = userEvent.setup();
    api.duplicateLibraryItem.mockResolvedValue({ id: 'r3' });
    refresh.mockResolvedValue(undefined);
    renderHarness();
    await screen.findByRole('button', { name: /Biolog/ });
    await openMenu(user, 'Pulpos');
    await user.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    await waitFor(() => expect(api.duplicateLibraryItem).toHaveBeenCalledWith('research', 'r2'));
    await openMenu(user, 'Pulpos');
    await user.click(screen.getByRole('menuitem', { name: 'Actualizar' }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it('explains the pending migration and still offers rename and delete', async () => {
    const user = userEvent.setup();
    api.listLibraryFolders.mockRejectedValue(
      new ApiError({ statusCode: 503, error: 'Service Unavailable', message: 'pendiente' }),
    );
    renderHarness();
    expect(await screen.findByText(/library_folders/)).toBeInTheDocument();
    await openMenu(user, 'Ajolotes');
    expect(screen.queryByRole('menuitem', { name: 'Mover a carpeta' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Renombrar' })).toBeInTheDocument();
  });
});
