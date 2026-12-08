import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LinkedScriptCard from './LinkedScriptCard';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const projects = vi.hoisted(() => ({ data: [] as Array<Record<string, unknown>> }));
vi.mock('../../hooks/useStudioProjectsQuery', () => ({ useStudioProjectsQuery: () => projects }));

const api = vi.hoisted(() => ({
  listScripts: vi.fn(),
  getScript: vi.fn(),
  createScript: vi.fn(),
  linkScriptToProject: vi.fn(),
}));
vi.mock('@/modules/script/api/scripts.api', () => api);

const script = (overrides: Record<string, unknown> = {}) => ({
  id: 'sc1',
  title: 'Ajolotes',
  status: 'READY',
  research: null,
  tone: 'didactico',
  durationSeconds: 45,
  wordCount: 3,
  estimatedSeconds: 2,
  excerpt: '',
  projectCount: 0,
  createdAt: '2026-11-12T10:00:00.000Z',
  updatedAt: '2026-11-12T10:00:00.000Z',
  blocks: [
    { id: 'b1', kind: 'hook', text: '¿Sabías?', factIds: [] },
    { id: 'b2', kind: 'body', text: 'Regenera.', factIds: [] },
  ],
  projects: [],
  ...overrides,
});

const renderCard = (onScriptLinked = vi.fn()) => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LinkedScriptCard projectId="p1" onScriptLinked={onScriptLinked} />
    </QueryClientProvider>,
  );
  return onScriptLinked;
};

describe('LinkedScriptCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listScripts.mockResolvedValue([script()]);
  });

  it('starts a workshop script from the research of the video', async () => {
    const user = userEvent.setup();
    projects.data = [{ id: 'p1', scriptId: null, researchId: 'r1' }];
    api.createScript.mockResolvedValue(script({ id: 'sc2', projects: [{ id: 'p1', title: 'Video' }] }));
    renderCard();
    await user.click(screen.getByRole('button', { name: 'Crear desde la investigación de este video' }));
    expect(api.createScript.mock.calls[0][0]).toEqual({ projectId: 'p1', researchId: 'r1' });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/app/studio/guion/sc2'));
  });

  it('uses a ready script and copies its narration into the video', async () => {
    const user = userEvent.setup();
    projects.data = [{ id: 'p1', scriptId: null, researchId: null }];
    api.linkScriptToProject.mockResolvedValue(script());
    const onScriptLinked = renderCard();
    expect(screen.getByRole('button', { name: 'Crear guion en el taller' })).toBeInTheDocument();
    await screen.findByRole('option', { name: /Ajolotes/ });
    await user.selectOptions(screen.getByLabelText('Guion del taller'), 'sc1');
    await user.click(screen.getByRole('button', { name: 'Usar en este video' }));
    expect(api.linkScriptToProject).toHaveBeenCalledWith('sc1', 'p1');
    await waitFor(() => expect(onScriptLinked).toHaveBeenCalledWith('¿Sabías?\n\nRegenera.'));
  });

  it('opens the linked script and brings its latest text', async () => {
    const user = userEvent.setup();
    projects.data = [{ id: 'p1', scriptId: 'sc1', researchId: null }];
    api.getScript.mockResolvedValue(script());
    api.linkScriptToProject.mockResolvedValue(script());
    const onScriptLinked = renderCard();
    expect(await screen.findByText('Ajolotes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir en el taller' })).toHaveAttribute('href', '/app/studio/guion/sc1');
    await user.click(screen.getByRole('button', { name: 'Traer la última versión' }));
    await waitFor(() => expect(onScriptLinked).toHaveBeenCalledWith('¿Sabías?\n\nRegenera.'));
  });
});
