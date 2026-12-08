import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/common/api/ApiError';
import { PanelGuard } from './PanelGuard';

const replace = vi.fn();
const refetch = vi.fn();
const session: { data: { role: string } | undefined; error: unknown } = {
  data: undefined,
  error: null,
};

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/common/hooks/useCurrentUser', () => ({
  useCurrentUser: () => ({
    data: session.data,
    isPending: false,
    isError: session.error !== null,
    error: session.error,
    refetch,
    isFetching: false,
  }),
}));

const apiError = (statusCode: number) =>
  new ApiError({ statusCode, error: 'Error', message: `status ${statusCode}` });

const renderGuard = () =>
  render(
    <PanelGuard panelId="admin">
      <p>contenido del panel</p>
    </PanelGuard>,
  );

describe('PanelGuard', () => {
  beforeEach(() => {
    replace.mockReset();
    session.data = undefined;
    session.error = null;
  });

  it('renders the panel for an allowed role', () => {
    session.data = { role: 'CLIENT' };
    renderGuard();
    expect(screen.getByText('contenido del panel')).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it('sends a 401 to login and a 403 to unauthorized', () => {
    session.error = apiError(401);
    const { unmount } = renderGuard();
    expect(replace).toHaveBeenCalledWith('/login');
    unmount();

    replace.mockReset();
    session.error = apiError(403);
    renderGuard();
    expect(replace).toHaveBeenCalledWith('/unauthorized');
  });

  it('keeps the user signed in on a 429 and offers a retry', () => {
    session.error = apiError(429);
    renderGuard();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByText('No pudimos confirmar tu sesión')).toBeInTheDocument();
    screen.getByRole('button', { name: 'Reintentar' }).click();
    expect(refetch).toHaveBeenCalled();
  });

  it('does not log out on a network error either', () => {
    session.error = new TypeError('Failed to fetch');
    renderGuard();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByText(/No hubo respuesta del servidor/)).toBeInTheDocument();
  });
});
