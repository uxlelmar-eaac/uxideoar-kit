import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Link from 'next/link';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';
import { IconButton } from './IconButton';

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Guardar</Button>
      </form>,
    );
    expect(screen.getByRole('button', { name: 'Guardar' })).toHaveAttribute('type', 'button');
  });

  it('disables itself and announces progress while loading', async () => {
    const onClick = vi.fn();
    render(
      <Button loading loadingLabel="Guardando…" onClick={onClick}>
        Guardar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Guardando…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders icons around the label', () => {
    render(
      <Button iconStart={<svg data-testid="start" />} iconEnd={<svg data-testid="end" />}>
        Exportar
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Exportar' });
    expect(button.firstElementChild).toHaveAttribute('data-testid', 'start');
    expect(button.lastElementChild).toHaveAttribute('data-testid', 'end');
  });

  it('styles its child instead of rendering a button with asChild', () => {
    render(
      <Button asChild variant="secondary">
        <Link href="/app/studio" className="extra">
          Ir al estudio
        </Link>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Ir al estudio' });
    expect(link).toHaveClass('extra');
    expect(link.className).toMatch(/secondary/);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('IconButton', () => {
  it('uses its required aria-label as accessible name and tooltip', () => {
    render(<IconButton aria-label="Cerrar" icon={<svg />} />);
    const button = screen.getByRole('button', { name: 'Cerrar' });
    expect(button).toHaveAttribute('title', 'Cerrar');
    expect(button).toHaveAttribute('type', 'button');
  });
});
