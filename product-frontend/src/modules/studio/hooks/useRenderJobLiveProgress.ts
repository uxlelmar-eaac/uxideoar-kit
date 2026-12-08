'use client';

import { useEffect, useState } from 'react';
import type { RenderJob, RenderJobStatus } from '../api/render-jobs.api';

export type LiveProgress = {
  status: RenderJobStatus;
  progress: number;
  stage: string;
};

const isClosed = (status: RenderJobStatus): boolean =>
  status === 'SUCCEEDED' || status === 'FAILED' || status === 'CANCELLED';

/** SSE progress for a render job id. */
export function useRenderJobLiveProgress(
  jobId: string | null,
  job: RenderJob | undefined,
): { liveProgress: LiveProgress | null; isWorking: boolean } {
  const [live, setLive] = useState<LiveProgress | null>(null);

  useEffect(() => {
    setLive(null);
    if (!jobId || typeof EventSource === 'undefined') return;
    const source = new EventSource(`/backend/render-jobs/${jobId}/events`);
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as LiveProgress;
        setLive({
          status: data.status,
          progress: data.progress,
          stage: data.stage,
        });
        if (isClosed(data.status)) source.close();
      } catch {
        /* ignore */
      }
    };
    return () => source.close();
  }, [jobId]);

  const liveProgress =
    live ??
    (job
      ? { status: job.status, progress: job.progress, stage: job.stage }
      : null);

  return {
    liveProgress,
    isWorking: liveProgress !== null && !isClosed(liveProgress.status),
  };
}
