import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { SidebarFooter } from './SidebarAdmin.footer';

const baseProps = {
  editMode: false,
  onLogout: vi.fn(),
  onFinishEdit: vi.fn(),
};

describe('SidebarFooter — acciones extra del panel', () => {
  it('only shows log out without extras; move, edit and hide live in Profile', () => {
    render(<SidebarFooter {...baseProps} />);
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ocultar el menú lateral' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mover la barra/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Crear usuario' })).not.toBeInTheDocument();
  });

  it('offers Listo while reordering and ends the edit', async () => {
    const user = userEvent.setup();
    const onFinishEdit = vi.fn();
    render(<SidebarFooter {...baseProps} editMode onFinishEdit={onFinishEdit} />);
    await user.click(screen.getByRole('button', { name: 'Terminar edición del menú' }));
    expect(onFinishEdit).toHaveBeenCalledTimes(1);
  });

  it('pinta los extras y delega el run en onExtraAction', async () => {
    const user = userEvent.setup();
    const run = vi.fn();
    const onExtraAction = vi.fn();
    render(
      <SidebarFooter
        {...baseProps}
        extraActions={[
          { id: 'create', label: 'Crear', title: 'Crear usuario', icon: <span aria-hidden>+</span>, onClick: run },
        ]}
        onExtraAction={onExtraAction}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(onExtraAction).toHaveBeenCalledTimes(1);
    expect(onExtraAction).toHaveBeenCalledWith(run);
    expect(run).not.toHaveBeenCalled();
  });

  it('usa el label como nombre accesible si no hay title', () => {
    render(
      <SidebarFooter
        {...baseProps}
        extraActions={[{ id: 'x', label: 'Exportar', icon: null, onClick: vi.fn() }]}
        onExtraAction={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Exportar' })).toBeInTheDocument();
  });
});
