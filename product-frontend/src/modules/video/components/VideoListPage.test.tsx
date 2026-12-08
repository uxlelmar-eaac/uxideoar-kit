import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { VideoSummary } from '../api/videos.api';
import { VideoListPage } from './VideoListPage';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/app/studio/videos' }));
vi.mock('./VideoStartForm', () => ({ VideoStartForm: () => null }));

const api = vi.hoisted(() => ({ listVideos: vi.fn(), deleteVideo: vi.fn(), listLooseRenders: vi.fn() }));
vi.mock('../api/videos.api', () => api);

const folders = vi.hoisted(() => ({
  listLibraryFolders: vi.fn(),
  createLibraryFolder: vi.fn(),
  updateLibraryFolder: vi.fn(),
  deleteLibraryFolder: vi.fn(),
  updateLibraryItem: vi.fn(),
  duplicateLibraryItem: vi.fn(),
}));
vi.mock('@/modules/library/api/library.api', () => folders);
vi.mock('@/modules/studio/api/studio-projects.api', () => ({ listStudioProjects: vi.fn().mockResolvedValue([]) }));

const video = (id: string, title: string): VideoSummary =>
  ({
    id,
    title,
    status: 'draft',
    formats: [],
    latestReady: [],
    inProgress: [],
    project: null,
    createdAt: '2026-11-12T10:00:00.000Z',
    updatedAt: '2026-11-12T10:00:00.000Z',
  }) as unknown as VideoSummary;

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <VideoListPage />
    </QueryClientProvider>,
  );

describe('VideoListPage library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    folders.listLibraryFolders.mockResolvedValue({
      folders: [{ id: 'f1', name: 'Shorts', parentId: null, itemCount: 1 }],
      placements: { v2: 'f1' },
    });
  });

  it('filters videos by folder and deletes one after confirming', async () => {
    const user = userEvent.setup();
    api.listVideos.mockResolvedValue([video('v1', 'Ajolote largo'), video('v2', 'Ajolote corto')]);
    api.deleteVideo.mockResolvedValue(undefined);
    renderPage();
    await user.click(await screen.findByRole('button', { name: /^Shorts/ }));
    expect(screen.queryByRole('link', { name: 'Ajolote largo' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Ajolote corto' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Más acciones: Ajolote corto' }));
    await user.click(screen.getByRole('menuitem', { name: 'Eliminar' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Eliminar video' })).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => expect(api.deleteVideo).toHaveBeenCalledWith('v2'));
  });
});
