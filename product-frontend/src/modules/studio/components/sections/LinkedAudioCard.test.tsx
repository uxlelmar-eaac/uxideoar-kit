import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import LinkedAudioCard from './LinkedAudioCard';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const projects = vi.hoisted(() => ({ data: [] as Array<Record<string, unknown>> }));
vi.mock('../../hooks/useStudioProjectsQuery', () => ({ useStudioProjectsQuery: () => projects }));

const api = vi.hoisted(() => ({
  listAudioTracks: vi.fn(),
  getAudioTrack: vi.fn(),
  createAudioTrack: vi.fn(),
  linkAudioTrackToProject: vi.fn(),
}));
vi.mock('@/modules/audio/api/audio-tracks.api', () => api);

const track = (overrides: Record<string, unknown> = {}) => ({
  id: 'at1',
  title: 'Narración del ajolote',
  status: 'READY',
  engine: 'edge',
  script: { id: 'sc1', title: 'Ajolotes' },
  blockCount: 3,
  narratedCount: 3,
  lengthMs: 42_000,
  hasMusic: true,
  effectCount: 0,
  projectCount: 1,
  previewUrl: '/backend/assets/5/content',
  voiceUrl: '/backend/assets/3/content',
  projects: [],
  createdAt: '2026-11-13T00:00:00.000Z',
  updatedAt: '2026-11-13T00:00:00.000Z',
  ...overrides,
});

function renderCard(projectId: string | null = 'p1') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LinkedAudioCard projectId={projectId} />
    </QueryClientProvider>,
  );
}

describe('LinkedAudioCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listAudioTracks.mockResolvedValue([]);
  });

  it('asks for a workshop script before creating a track', () => {
    projects.data = [{ id: 'p1', title: 'Video', scriptId: null, audioTrackId: null }];
    renderCard();
    expect(screen.getByText(/Vincula primero un guion/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear desde el guion de este video' })).toBeDisabled();
  });

  it('creates a track from the project script and opens it', async () => {
    projects.data = [{ id: 'p1', title: 'Video', scriptId: 'sc1', audioTrackId: null }];
    api.createAudioTrack.mockResolvedValue(track({ id: 'at9', projects: [{ id: 'p1', title: 'Video' }] }));
    renderCard();
    await userEvent.click(screen.getByRole('button', { name: 'Crear desde el guion de este video' }));
    await waitFor(() => expect(api.createAudioTrack).toHaveBeenCalledWith({ projectId: 'p1' }));
    expect(push).toHaveBeenCalledWith('/app/studio/voz-y-musica/at9');
  });

  it('shows the linked track with a link to the workshop', async () => {
    projects.data = [{ id: 'p1', title: 'Video', scriptId: 'sc1', audioTrackId: 'at1' }];
    api.getAudioTrack.mockResolvedValue(track());
    renderCard();
    expect(await screen.findByText('Narración del ajolote')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir en el taller' })).toHaveAttribute('href', '/app/studio/voz-y-musica/at1');
    expect(screen.queryByText(/mezclada/)).not.toBeInTheDocument();
  });

  it('warns when the linked track has not been mixed', async () => {
    projects.data = [{ id: 'p1', title: 'Video', scriptId: 'sc1', audioTrackId: 'at1' }];
    api.getAudioTrack.mockResolvedValue(track({ voiceUrl: null, previewUrl: null, status: 'DRAFT' }));
    renderCard();
    expect(await screen.findByText(/mezclada/)).toBeInTheDocument();
  });
});
