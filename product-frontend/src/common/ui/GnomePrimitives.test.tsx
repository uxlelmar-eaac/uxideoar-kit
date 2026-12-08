import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ActionRow, BoxedList, ExpanderRow } from './BoxedList';
import { MenuButton, Popover } from './Popover';
import { ToastProvider, useToast } from './Toast';

function ToastTrigger({ onDismiss, onAction }: { onDismiss: () => void; onAction: () => void }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => toast.show({ message: 'Fuente quitada', actionLabel: 'Deshacer', onAction, onDismiss, timeoutMs: 1000 })}
    >
      Quitar
    </button>
  );
}

describe('BoxedList', () => {
  it('renders activatable rows as buttons and opens expander rows lazily', async () => {
    const user = userEvent.setup();
    const onActivate = vi.fn();
    const onFirstExpand = vi.fn();
    render(
      <BoxedList title="Investigaciones">
        <ActionRow title="Ajolotes" subtitle="3 fuentes" onActivate={onActivate} />
        <ExpanderRow title="En tus proyectos" onFirstExpand={onFirstExpand}>
          <ActionRow title="Proyecto viejo" />
        </ExpanderRow>
      </BoxedList>,
    );
    await user.click(screen.getByRole('button', { name: /Ajolotes/ }));
    expect(onActivate).toHaveBeenCalledOnce();

    const expander = screen.getByRole('button', { name: 'En tus proyectos' });
    expect(expander).toHaveAttribute('aria-expanded', 'false');
    await user.click(expander);
    await user.click(expander);
    await user.click(expander);
    expect(expander).toHaveAttribute('aria-expanded', 'true');
    expect(onFirstExpand).toHaveBeenCalledOnce();
    expect(screen.getByText('Proyecto viejo')).toBeVisible();
  });
});

describe('Popover', () => {
  it('opens from its trigger and closes with Escape', async () => {
    const user = userEvent.setup();
    render(
      <Popover trigger="Buscar">
        <input aria-label="Consulta" />
      </Popover>,
    );
    await user.click(screen.getByRole('button', { name: 'Buscar' }));
    expect(screen.getByLabelText('Consulta')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByLabelText('Consulta')).toBeNull();
    expect(screen.getByRole('button', { name: 'Buscar' })).toHaveFocus();
  });

  it('runs a menu item and closes the menu', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<MenuButton label="Más acciones" icon="⋮" items={[{ label: 'Exportar', onSelect }]} />);
    await user.click(screen.getByRole('button', { name: 'Más acciones' }));
    await user.click(screen.getByRole('menuitem', { name: 'Exportar' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

describe('Toast', () => {
  it('undoes with its action instead of dismissing', async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const onAction = vi.fn();
    render(
      <ToastProvider>
        <ToastTrigger onDismiss={onDismiss} onAction={onAction} />
      </ToastProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Quitar' }));
    expect(screen.getByText('Fuente quitada')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('calls onDismiss when it times out', () => {
    vi.useFakeTimers();
    const onDismiss = vi.fn();
    render(
      <ToastProvider>
        <ToastTrigger onDismiss={onDismiss} onAction={vi.fn()} />
      </ToastProvider>,
    );
    act(() => screen.getByRole('button', { name: 'Quitar' }).click());
    act(() => vi.advanceTimersByTime(1000));
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(screen.queryByText('Fuente quitada')).toBeNull();
    vi.useRealTimers();
  });
});
