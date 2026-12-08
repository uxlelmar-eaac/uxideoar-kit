import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LinkedStoryboardCard from './LinkedStoryboardCard';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const projects = vi.hoisted(() => ({ data: [] as Array<Record<string, unknown>> }));
vi.mock('../../hooks/useStudioProjectsQuery', () => ({ useStudioProjectsQuery: () => projects }));

const api = vi.hoisted(() => ({
  listStoryboards: vi.fn(),
  getStoryboard: vi.fn(),
  createStoryboard: vi.fn(),
  linkStoryboardToProject: vi.fn(),
}));
vi.mock('@/modules/storyboard/api/storyboards.api', () => api);

const storyboard = (overrides: Record<string, unknown> = {}) => ({
  id: 'sb1',
  title: 'Escenas del ajolote',
  formatId: 'youtube',
  visualStyleId: null,
  lookId: null,
  sceneCount: 4,
  illustratedCount: 3,
  coverUrl: null,
  script: { id: 'sc1', title: 'Ajolotes' },
  audioTrack: null,
  projectCount: 1,
  scenes: [],
  narration: null,
  projects: [],
  createdAt: '2026-11-13T00:00:00.000Z',
  updatedAt: '2026-11-13T00:00:00.000Z',
  ...overrides,
});

function renderCard(projectId: string | null = 'p1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LinkedStoryboardCard projectId={projectId} />
    </QueryClientProvider>,
  );
}

describe('LinkedStoryboardCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listStoryboards.mockResolvedValue([]);
  });

  it('renders nothing without a project', () => {
    const { container } = renderCard(null);
    expect(container).toBeEmptyDOMElement();
  });

  it('creates a storyboard from the project scenes and opens it', async () => {
    projects.data = [{ id: 'p1', title: 'Video', storyboardId: null }];
    api.createStoryboard.mockResolvedValue(storyboard({ id: 'sb9', projects: [{ id: 'p1', title: 'Video' }] }));
    renderCard();
    await userEvent.click(screen.getByRole('button', { name: 'Crear con las escenas de este video' }));
    await waitFor(() => expect(api.createStoryboard).toHaveBeenCalledWith({ projectId: 'p1' }));
    expect(push).toHaveBeenCalledWith('/app/studio/escenas/sb9');
  });

  it('shows the linked storyboard with a link to the workshop', async () => {
    projects.data = [{ id: 'p1', title: 'Video', storyboardId: 'sb1' }];
    api.getStoryboard.mockResolvedValue(storyboard());
    renderCard();
    expect(await screen.findByText('Escenas del ajolote')).toBeInTheDocument();
    expect(screen.getByText(/3\/4 con imagen/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir en el taller' })).toHaveAttribute('href', '/app/studio/escenas/sb1');
  });
});
