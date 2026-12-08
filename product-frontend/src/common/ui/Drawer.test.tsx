import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

describe('Drawer', () => {
  it('is a labelled modal dialog that focuses its first control', () => {
    render(
      <Drawer open title="Opciones avanzadas" onClose={vi.fn()}>
        <input aria-label="Semilla" />
      </Drawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Opciones avanzadas' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'Cerrar panel' })).toHaveFocus();
  });

  it('closes with Escape and with its close button', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Drawer open title="Opciones avanzadas" onClose={onClose} side="start">
        <p>Contenido</p>
      </Drawer>,
    );
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Cerrar panel' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing while closed', () => {
    render(
      <Drawer open={false} title="Opciones avanzadas" onClose={vi.fn()}>
        <p>Contenido</p>
      </Drawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
