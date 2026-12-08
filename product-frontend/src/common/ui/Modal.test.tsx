import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

/**
 * Este componente sustituye a 6 modales que no atrapaban el foco, no cerraban
 * con Escape y no devolvían el foco al abridor. Estos tests fijan ese contrato.
 */

function BasicModal(props: Partial<React.ComponentProps<typeof Modal>> = {}) {
  return (
    <Modal open title="Editar usuario" onClose={vi.fn()} {...props}>
      <input aria-label="Nombre" />
      <input aria-label="Email" />
      <button type="button">Guardar</button>
    </Modal>
  );
}

/** Escenario realista: un botón de la página abre el modal. */
function PageWithModal({ dismissible = true }: { dismissible?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir modal
      </button>
      <button type="button">Otro botón de la página</button>
      <Modal
        open={open}
        title="Editar usuario"
        dismissible={dismissible}
        onClose={() => setOpen(false)}
      >
        <input aria-label="Nombre" />
        <button type="button">Guardar</button>
      </Modal>
    </>
  );
}

describe('Modal — semántica accesible', () => {
  it('no renderiza nada mientras está cerrado', () => {
    render(<BasicModal open={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('expone role="dialog" con aria-modal y título enlazado', () => {
    render(<BasicModal />);
    const dialog = screen.getByRole('dialog');

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleName('Editar usuario');
  });

  it('enlaza la descripción solo cuando se aporta', () => {
    const { unmount } = render(<BasicModal description="Cambia los datos" />);
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      'Cambia los datos',
    );
    unmount();

    render(<BasicModal />);
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby');
  });

  it('se renderiza en un portal sobre <body> (ningún ancestro puede recortarlo)', () => {
    const { container } = render(<BasicModal />);
    expect(container).toBeEmptyDOMElement();
    expect(document.body).toContainElement(screen.getByRole('dialog'));
  });

  it('el botón de cierre tiene nombre accesible', () => {
    render(<BasicModal />);
    expect(screen.getByRole('button', { name: 'Cerrar diálogo' })).toBeInTheDocument();
  });

  it('bloquea el scroll del body mientras está abierto y lo restaura al cerrar', () => {
    const { unmount } = render(<BasicModal />);
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('');
  });
});

/** Orden de tabulación real dentro del diálogo (el cierre va primero en el DOM). */
function focusOrder() {
  return [
    screen.getByRole('button', { name: 'Cerrar diálogo' }),
    screen.getByLabelText('Nombre'),
    screen.getByLabelText('Email'),
    screen.getByRole('button', { name: 'Guardar' }),
  ];
}

describe('Modal — foco inicial', () => {
  it('mueve el foco al primer elemento focalizable del diálogo', async () => {
    render(<BasicModal />);
    await waitFor(() => expect(focusOrder()[0]).toHaveFocus());
  });

  it('si no hay nada focalizable en el cuerpo, enfoca el botón de cierre', async () => {
    render(
      <Modal open title="Aviso" onClose={vi.fn()}>
        <p>Solo texto</p>
      </Modal>,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Cerrar diálogo' })).toHaveFocus(),
    );
  });
});

describe('Modal — trampa de foco', () => {
  it('Tab desde el último elemento vuelve al primero', async () => {
    const user = userEvent.setup();
    render(<BasicModal />);

    const order = focusOrder();
    order[order.length - 1].focus();
    await user.tab();

    expect(order[0]).toHaveFocus();
  });

  it('Shift+Tab desde el primero salta al último', async () => {
    const user = userEvent.setup();
    render(<BasicModal />);

    const order = focusOrder();
    order[0].focus();
    await user.tab({ shift: true });

    expect(order[order.length - 1]).toHaveFocus();
  });

  it('Shift+Tab desde el propio diálogo también salta al último', async () => {
    const user = userEvent.setup();
    render(<BasicModal />);

    screen.getByRole('dialog').focus();
    await user.tab({ shift: true });

    const order = focusOrder();
    expect(order[order.length - 1]).toHaveFocus();
  });

  it('el foco nunca sale del diálogo al tabular en círculo', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Fuera del modal</button>
        <BasicModal />
      </>,
    );

    const dialog = screen.getByRole('dialog');
    screen.getByRole('button', { name: 'Cerrar diálogo' }).focus();

    for (let i = 0; i < 10; i++) {
      await user.tab();
      expect(dialog).toContainElement(document.activeElement as HTMLElement);
    }
  });

  it('Tab entre elementos intermedios avanza con normalidad', async () => {
    const user = userEvent.setup();
    render(<BasicModal />);

    const order = focusOrder();
    for (let i = 0; i < order.length - 1; i++) {
      order[i].focus();
      await user.tab();
      expect(order[i + 1]).toHaveFocus();
    }
  });
});

describe('Modal — cierre con Escape', () => {
  it('Escape invoca onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BasicModal onClose={onClose} />);

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('con dismissible={false} Escape NO cierra (p. ej. mientras guarda)', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BasicModal onClose={onClose} dismissible={false} />);

    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('deja de escuchar Escape una vez desmontado', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { unmount } = render(<BasicModal onClose={onClose} />);

    unmount();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('el botón de cierre invoca onClose', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BasicModal onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Cerrar diálogo' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Modal — devolución del foco al abridor', () => {
  it('al cerrar, el foco vuelve al botón que abrió el modal', async () => {
    const user = userEvent.setup();
    render(<PageWithModal />);

    const opener = screen.getByRole('button', { name: 'Abrir modal' });
    await user.click(opener);
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument());
    expect(opener).not.toHaveFocus();

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(opener).toHaveFocus();
    });
  });

  it('también devuelve el foco al cerrar con el botón de cierre', async () => {
    const user = userEvent.setup();
    render(<PageWithModal />);

    const opener = screen.getByRole('button', { name: 'Abrir modal' });
    await user.click(opener);
    await user.click(screen.getByRole('button', { name: 'Cerrar diálogo' }));

    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('con dismissible={false} el modal sigue abierto y el foco no vuelve', async () => {
    const user = userEvent.setup();
    render(<PageWithModal dismissible={false} />);

    const opener = screen.getByRole('button', { name: 'Abrir modal' });
    await user.click(opener);
    await user.keyboard('{Escape}');

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(opener).not.toHaveFocus();
  });
});

describe('Modal — cierre por clic en el velo', () => {
  it('un mousedown en el velo cierra', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { baseElement } = render(<BasicModal onClose={onClose} />);

    const overlay = screen.getByRole('dialog').parentElement as HTMLElement;
    expect(baseElement).toContainElement(overlay);

    await user.click(overlay);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('un clic DENTRO del diálogo no cierra', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BasicModal onClose={onClose} />);

    await user.click(screen.getByLabelText('Nombre'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('con dismissible={false} el velo no cierra', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<BasicModal onClose={onClose} dismissible={false} />);

    await user.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Modal — formulario opcional', () => {
  it('con onSubmit envuelve el contenido en un <form> y lo envía', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());

    render(
      <Modal
        open
        title="Crear usuario"
        onClose={vi.fn()}
        onSubmit={onSubmit}
        footer={<button type="submit">Crear</button>}
      >
        <input aria-label="Nombre" />
      </Modal>,
    );

    await user.click(screen.getByRole('button', { name: 'Crear' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('sin onSubmit no hay <form> (evita submits accidentales)', () => {
    const { baseElement } = render(<BasicModal />);
    expect(baseElement.querySelector('form')).toBeNull();
  });
});
