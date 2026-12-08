import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { expect, vi } from 'vitest';
import { FALLBACK_CARDS } from '../hooks/useStyleCards';
import StudioPage from './StudioPage';

const { post, get, del } = vi.hoisted(() => ({
  post: vi.fn(),
  get: vi.fn(),
  del: vi.fn(),
}));

export { post, get, del };

vi.mock('@/common/api/HttpClient', () => ({
  httpClient: {
    post: (...args: unknown[]) => post(...args),
    get: (...args: unknown[]) => get(...args),
    delete: (...args: unknown[]) => del(...args),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('./sections/LinkedStoryboardCard', () => ({
  default: () => null,
  useProjectStoryboard: () => ({ storyboardId: null }),
}));

vi.mock('@/common/config/environment', () => ({
  config: { BACKEND_URL: 'http://api.test:4005' },
}));

export const renderJobPayload = () => {
  const call = post.mock.calls.find((entry) => entry[0] === '/render-jobs');
  return call?.[1] as Record<string, unknown> | undefined;
};

export const baseJob = {
  id: 'job-1',
  source: { templateId: 'explainer-horizontal', scriptText: 'Hola', voiceEnabled: false },
  artifacts: [],
  failureReason: null,
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

export const queuedJob = { ...baseJob, status: 'QUEUED' as const };

export const succeededJob = {
  ...baseJob,
  status: 'SUCCEEDED' as const,
  artifacts: [
    { kind: 'VIDEO' as const, relativePath: 'video.mp4', byteSize: 1024, checksumSha256: 'a' },
  ],
};

export const failedJob = {
  ...baseJob,
  status: 'FAILED' as const,
  failureReason: 'ffmpeg exited with code 1',
};

export const studioProject = {
  id: 'proj-1',
  styleId: 'explicativo',
  title: 'Video',
  slug: 'video',
  formatId: 'youtube',
  status: 'ACTIVE',
  brief: null,
  workspacePath: '/tmp',
  createdAt: '2026-11-04T00:00:00.000Z',
  updatedAt: '2026-11-04T00:00:00.000Z',
};

export const emptyProgress = {
  stages: [],
  current: -1,
  finished: true,
  activeWait: null,
  hasActiveJob: false,
};

export const mockGet = (job: unknown) => {
  get.mockImplementation((path: string) => {
    if (path === '/assets') {
      return Promise.resolve([]);
    }
    if (path === '/styles/cards') {
      return Promise.resolve(FALLBACK_CARDS);
    }
    if (path === '/research' || path === '/scripts') {
      return Promise.resolve([]);
    }
    if (path === '/studio/projects') {
      return Promise.resolve([{ ...studioProject, researchId: null }]);
    }
    if (typeof path === 'string' && path.includes('/stages')) {
      return Promise.resolve(emptyProgress);
    }
    if (typeof path === 'string' && path.includes('/messages')) {
      return Promise.resolve([]);
    }
    return Promise.resolve(job);
  });
};

export const mockStudioPosts = (renderResult: unknown = queuedJob) => {
  post.mockImplementation((path: string, body?: unknown) => {
    if (path === '/studio/projects') {
      return Promise.resolve({
        ...studioProject,
        ...(body && typeof body === 'object' ? body : {}),
        id: 'proj-1',
      });
    }
    if (typeof path === 'string' && path.endsWith('/chat')) {
      return Promise.resolve({
        reply: 'ok',
        messages: [],
        toolsRun: [],
      });
    }
    if (typeof path === 'string' && path.endsWith('/research')) {
      const content =
        body && typeof body === 'object' && 'content' in body
          ? String((body as { content: unknown }).content)
          : '';
      return Promise.resolve({
        readyKey: 'research.md',
        markdown: `# Sources\n\nTopic: ${content}\n\n## Source 1\nTema: ${content}\nTexto:\n${content}`,
        urls: [],
      });
    }
    if (path === '/render-jobs/scripts') {
      return Promise.resolve({
        scriptText: 'Guion generado por el motor.',
        wordCount: 5,
        estimatedSeconds: 2,
        tone: 'didactico',
      });
    }
    if (path === '/render-jobs/scripts/angles') {
      return Promise.resolve({ angles: ['Uno', 'Dos', 'Tres'] });
    }
    if (path === '/ai/images') {
      return Promise.resolve({ id: 8, name: 'faro.png', kind: 'IMAGE' });
    }
    return Promise.resolve(renderResult);
  });
};

export const renderPage = (props: { projectId?: string; autoStart?: boolean } = {}) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <StudioPage {...props} />
    </QueryClientProvider>,
  );
};

/** Opens a project stage from the left navigation (Investigación, Guion, Escenas…). */
export const openStage = async (user: ReturnType<typeof userEvent.setup>, label: string) => {
  const nav = screen.getByRole('navigation', { name: 'Etapas del proyecto' });
  await user.click(within(nav).getByRole('button', { name: new RegExp(`^${label}`) }));
  expect(screen.getByRole('heading', { level: 2, name: label })).toBeInTheDocument();
};

export const resetStudioMocks = () => {
  window.history.replaceState(null, '', '/');
  post.mockReset();
  get.mockReset();
  mockGet(queuedJob);
  mockStudioPosts();
  try {
    window.localStorage?.removeItem('uxideoar.studio-style');
  } catch {
    // jsdom without localStorage
  }
};
