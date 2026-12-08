import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';
import { MenuButton } from './Popover';
import { placePanel } from './popoverPosition';

const VIEWPORT = { width: 1000, height: 800 };
const PANEL = { width: 200, height: 150 };

describe('placePanel', () => {
  it('opens below the trigger, aligned to its end', () => {
    const placement = placePanel(
      { top: 100, bottom: 132, left: 700, right: 732 },
      PANEL,
      'end',
      VIEWPORT,
    );
    expect(placement).toMatchObject({ side: 'below', top: 140, left: 532 });
  });

  it('flips above when the trigger is near the bottom of the screen', () => {
    const placement = placePanel(
      { top: 720, bottom: 752, left: 100, right: 132 },
      PANEL,
      'start',
      VIEWPORT,
    );
    expect(placement).toMatchObject({ side: 'above', top: 720 - 8 - 150, left: 100 });
  });

  it('stays inside the viewport horizontally', () => {
    expect(
      placePanel({ top: 0, bottom: 30, left: 2, right: 30 }, PANEL, 'end', VIEWPORT).left,
    ).toBe(8);
    expect(
      placePanel({ top: 0, bottom: 30, left: 950, right: 990 }, PANEL, 'start', VIEWPORT).left,
    ).toBe(792);
  });
});

describe('MenuButton', () => {
  it('renders its menu outside a container that clips overflow', async () => {
    const user = userEvent.setup();
    render(
      <ul data-testid="clipping-list" style={{ overflow: 'hidden' }}>
        <li>
          <MenuButton
            label="Más acciones"
            icon="⋮"
            items={[{ label: 'Renombrar', onSelect: vi.fn() }]}
          />
        </li>
      </ul>,
    );
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    const menu = screen.getByRole('menu', { name: 'Más acciones' });
    expect(screen.getByTestId('clipping-list')).not.toContainElement(menu);
    expect(screen.getByRole('menuitem', { name: 'Renombrar' })).toHaveFocus();
  });

  it('keeps the menu inside a modal so its focus trap still reaches it, and closes on an outside click', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Modal open title="Editar" onClose={vi.fn()}>
        <MenuButton label="Opciones" icon="⋮" items={[{ label: 'Duplicar', onSelect }]} />
      </Modal>,
    );
    await user.click(screen.getByRole('button', { name: 'Opciones' }));
    expect(screen.getByRole('dialog', { name: 'Editar' })).toContainElement(
      screen.getByRole('menu'),
    );
    await user.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes when a scroll takes its trigger out of view instead of floating over other content', async () => {
    const user = userEvent.setup();
    render(
      <MenuButton
        label="Más acciones"
        icon="⋮"
        items={[{ label: 'Eliminar', onSelect: vi.fn() }]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Más acciones' });
    await user.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();

    trigger.getBoundingClientRect = () => new DOMRect(100, -200, 32, 32);
    fireEvent.scroll(window);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
