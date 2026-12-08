'use client';

import { useEffect, useState } from 'react';
import type { StagesProgress } from '../api/styles.api';

/**
 * Live stage checklist for a studio project (SSE). Mirrors Sloth's
 * `sloth-etapas` refresh while the agent writes artifacts or a render runs.
 */
export function useStudioStagesLive(
  projectId: string | null,
  initial: StagesProgress | null,
): StagesProgress | null {
  const [live, setLive] = useState<StagesProgress | null>(null);

  useEffect(() => {
    setLive(null);
    if (!projectId || typeof EventSource === 'undefined') return;

    const source = new EventSource(
      `/backend/studio/projects/${projectId}/stages/events`,
    );
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const data = JSON.parse(event.data) as StagesProgress;
        if (!Array.isArray(data.stages)) return;
        setLive({
          stages: data.stages,
          current: data.current,
          finished: data.finished,
          activeWait: data.activeWait,
          hasActiveJob: Boolean(data.hasActiveJob),
        });
        if (data.finished && !data.hasActiveJob) {
          source.close();
        }
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => source.close();
  }, [projectId]);

  return live ?? initial;
}
