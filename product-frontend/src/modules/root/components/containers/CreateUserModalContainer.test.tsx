import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateUserModalContainer } from './CreateUserModalContainer';

const create = vi.fn();
const notify = vi.fn();

vi.mock('../../hooks/useRootUserMutations', () => ({
  useRootUserMutations: () => ({ create, isCreating: false, extractMessage: (e: Error) => e.message }),
}));
vi.mock('@/common/notifications/useNotification', () => ({
  useNotification: () => ({ notify }),
}));

const fillAndSubmit = () => {
  fireEvent.change(screen.getByLabelText('Nombre de usuario', { exact: false }), { target: { value: 'ana' } });
  fireEvent.change(screen.getByLabelText(/^Nombre/, { selector: 'input:not([autocomplete])' }), {
    target: { value: 'Ana' },
  });
  fireEvent.change(screen.getByLabelText('Correo', { exact: false }), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText('Contraseña', { exact: false }), { target: { value: 'Temporal-2026!x' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear' }));
};

describe('CreateUserModalContainer', () => {
  beforeEach(() => {
    create.mockReset();
    notify.mockReset();
  });

  it('confirms the access email went out', async () => {
    create.mockResolvedValue({ id: 9, accessEmailSent: true });
    render(<CreateUserModalContainer onClose={vi.fn()} />);

    fillAndSubmit();

    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringContaining('correo'), 'success'));
  });

  it('asks ROOT to share the access when the email could not be sent', async () => {
    create.mockResolvedValue({ id: 9, accessEmailSent: false });
    render(<CreateUserModalContainer onClose={vi.fn()} />);

    fillAndSubmit();

    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringContaining('compártele'), 'alert'));
  });
});
