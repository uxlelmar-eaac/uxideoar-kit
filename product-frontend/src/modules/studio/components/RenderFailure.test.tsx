import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderFailureCopy } from '../i18n/renderFailure.es';
import RenderFailure from './RenderFailure';

const retryRenderJob = vi.fn();

vi.mock('../api/render-jobs.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/render-jobs.api')>()),
  retryRenderJob: (id: string) => retryRenderJob(id),
}));

const wrap = (node: ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      {node}
    </QueryClientProvider>,
  );

describe('RenderFailure', () => {
  it('explains the failure and keeps the raw reason as detail', () => {
    wrap(<RenderFailure failureReason="edge-tts exited with code 1" jobId="job-1" />);
    expect(screen.getByText(renderFailureCopy.voice)).toBeInTheDocument();
    expect(screen.getByText('edge-tts exited with code 1')).toBeInTheDocument();
  });

  it('retries and hands the new job to the caller', async () => {
    retryRenderJob.mockResolvedValue({ id: 'job-2', status: 'QUEUED' });
    const onRetried = vi.fn();
    wrap(<RenderFailure failureReason={null} jobId="job-1" onRetried={onRetried} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(onRetried).toHaveBeenCalledWith(expect.objectContaining({ id: 'job-2' })));
    expect(retryRenderJob).toHaveBeenCalledWith('job-1');
  });

  it('says so when the retry is refused', async () => {
    retryRenderJob.mockRejectedValue(new Error('Render job job-1 is RUNNING'));
    wrap(<RenderFailure failureReason={null} jobId="job-1" showReason={false} />);

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo reintentar');
  });
});
