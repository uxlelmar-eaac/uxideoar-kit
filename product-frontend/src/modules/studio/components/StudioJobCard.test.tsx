import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { RenderJob } from '../api/render-jobs.api';
import {
  studioDeliveryChangeRequests,
  studioJobCardCopy,
} from '../i18n/studioJobCard.es';
import StudioJobCard from './StudioJobCard';

vi.mock('../hooks/useRenderJobs', () => ({
  useCancelRenderJobMutation: () => ({
    isPending: false,
    mutate: vi.fn(),
  }),
}));

function renderCard(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

const succeededJob: RenderJob = {
  id: 'job-1',
  status: 'SUCCEEDED',
  source: {
    templateId: 'vertical-reel',
    scriptText: 'Hola mundo',
    voiceEnabled: true,
  },
  artifacts: [
    {
      kind: 'VIDEO',
      relativePath: 'video.mp4',
      byteSize: 10,
      checksumSha256: 'a',
    },
    {
      kind: 'THUMBNAIL',
      relativePath: 'thumbnail.png',
      byteSize: 2,
      checksumSha256: 'b',
    },
    {
      kind: 'SUBTITLES',
      relativePath: 'subtitles.srt',
      byteSize: 1,
      checksumSha256: 'c',
    },
  ],
  failureReason: null,
  progress: 100,
  stage: 'done',
  createdAt: '2026-11-04T00:00:00Z',
  updatedAt: '2026-11-04T00:01:00Z',
};

describe('StudioJobCard', () => {
  it('shows cover, download, open and quick changes when succeeded', async () => {
    const user = userEvent.setup();
    const onChangeRequest = vi.fn(async () => undefined);
    renderCard(
      <StudioJobCard
        isWorking={false}
        job={succeededJob}
        jobId="job-1"
        liveProgress={null}
        onChangeRequest={onChangeRequest}
      />,
    );

    expect(
      screen.getByAltText(studioJobCardCopy.coverAlt),
    ).toHaveAttribute(
      'src',
      '/backend/render-jobs/job-1/artifacts/THUMBNAIL',
    );
    expect(
      screen.getByRole('link', { name: studioJobCardCopy.downloadVideo }),
    ).toHaveAttribute('href', '/backend/render-jobs/job-1/artifacts/VIDEO');
    expect(
      screen.getByRole('link', { name: studioJobCardCopy.openVideo }),
    ).toHaveAttribute('target', '_blank');

    await user.click(
      screen.getByRole('button', { name: studioJobCardCopy.changeShorter }),
    );
    await waitFor(() =>
      expect(onChangeRequest).toHaveBeenCalledWith(
        studioDeliveryChangeRequests.shorter,
      ),
    );

    await user.click(
      screen.getByRole('button', { name: studioJobCardCopy.changePace }),
    );
    await waitFor(() =>
      expect(onChangeRequest).toHaveBeenCalledWith(
        studioDeliveryChangeRequests.morePace,
      ),
    );

    await user.click(
      screen.getByRole('button', { name: studioJobCardCopy.changeEnding }),
    );
    await waitFor(() =>
      expect(onChangeRequest).toHaveBeenCalledWith(
        studioDeliveryChangeRequests.changeEnding,
      ),
    );
  });

  it('disables quick changes while the agent is busy', () => {
    renderCard(
      <StudioJobCard
        agentBusy
        isWorking={false}
        job={succeededJob}
        jobId="job-1"
        liveProgress={null}
        onChangeRequest={vi.fn()}
      />,
    );
    expect(
      screen.getByRole('button', { name: studioJobCardCopy.changeMusic }),
    ).toBeDisabled();
    expect(
      screen.getByText(studioJobCardCopy.changeBusyHint),
    ).toBeInTheDocument();
  });

  it('shows cancel while the job is queued', () => {
    renderCard(
      <StudioJobCard
        isWorking
        job={{ ...succeededJob, status: 'QUEUED', progress: 0, stage: 'queued' }}
        jobId="job-1"
        liveProgress={{ status: 'QUEUED', progress: 0, stage: 'queued' }}
      />,
    );
    expect(
      screen.getByRole('button', { name: studioJobCardCopy.cancelJob }),
    ).toBeInTheDocument();
  });
});
