import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createColumnHelper } from '@tanstack/react-table';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { DataTable } from './DataTable';

interface Person {
  id: string;
  name: string;
  role: string;
}

const helper = createColumnHelper<Person>();
const columns = [
  helper.accessor('name', { header: 'Nombre' }),
  helper.accessor('role', { header: 'Rol' }),
];
const people: Person[] = [
  { id: '1', name: 'Ana', role: 'CLIENT' },
  { id: '2', name: 'Luis', role: 'ROOT' },
  { id: '3', name: 'Marta', role: 'CLIENT' },
];

describe('DataTable', () => {
  it('renders a captioned table with one row per item', () => {
    render(<DataTable label="Usuarios" data={people} columns={columns} getRowId={p => p.id} />);
    const table = screen.getByRole('table', { name: 'Usuarios' });
    expect(within(table).getAllByRole('row')).toHaveLength(4);
    expect(within(table).getByRole('columnheader', { name: 'Nombre' })).toBeInTheDocument();
  });

  it('shows loading and empty messages across all columns', () => {
    const { rerender } = render(<DataTable label="Usuarios" data={[]} columns={columns} loading />);
    expect(screen.getByRole('cell', { name: 'Cargando…' })).toHaveAttribute('colspan', '2');
    rerender(<DataTable label="Usuarios" data={[]} columns={columns} emptyMessage="Nadie todavía" />);
    expect(screen.getByRole('cell', { name: 'Nadie todavía' })).toBeInTheDocument();
  });

  it('filters rows with the search box', async () => {
    const user = userEvent.setup();
    render(<DataTable label="Usuarios" data={people} columns={columns} search={{ label: 'Buscar usuario' }} />);
    await user.type(screen.getByRole('searchbox', { name: 'Buscar usuario' }), 'mar');
    expect(screen.getByRole('cell', { name: 'Marta' })).toBeInTheDocument();
    expect(screen.queryByRole('cell', { name: 'Ana' })).toBeNull();
  });

  it('reports chip filter changes', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <DataTable
        label="Usuarios"
        data={people}
        columns={columns}
        chipFilter={{ label: 'Rol', value: null, onChange, options: [{ value: 'ROOT', label: 'Root' }] }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Root' }));
    expect(onChange).toHaveBeenCalledWith('ROOT');
  });

  it('paginates on the client and with server pagination', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<DataTable label="Usuarios" data={people} columns={columns} pageSize={2} />);
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(screen.getByRole('cell', { name: 'Marta' })).toBeInTheDocument();
    unmount();

    const onNext = vi.fn();
    render(
      <DataTable
        label="Registros"
        data={people}
        columns={columns}
        serverPagination={{ page: 3, pageCount: 3, onPrevious: vi.fn(), onNext }}
      />,
    );
    expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
  });
});
