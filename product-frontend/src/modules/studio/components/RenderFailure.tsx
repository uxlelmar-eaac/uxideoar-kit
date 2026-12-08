'use client';

import { Button } from '@/common/ui';
import type { RenderJob } from '../api/render-jobs.api';
import { useRetryRenderJobMutation } from '../hooks/useRenderJobs';
import { renderFailureCopy as COPY } from '../i18n/renderFailure.es';
import { renderFailureMessage } from '../lib/renderFailureMessage';
import local from '../styles/RenderFailure.module.css';
import styles from '../styles/StudioStages.module.css';

/** A failed or cancelled job: what went wrong in plain words, and a retry. */
export default function RenderFailure({
  jobId,
  failureReason,
  showReason = true,
  onRetried,
}: {
  jobId: string;
  failureReason: string | null;
  showReason?: boolean;
  onRetried?: (job: RenderJob) => void;
}) {
  const retry = useRetryRenderJobMutation();
  const { message, detail } = renderFailureMessage(failureReason);

  return (
    <div className={local.renderFailure}>
      {showReason && <p className={styles.alert}>{message}</p>}
      {showReason && detail && (
        <details className={styles.hint}>
          <summary>{COPY.detail}</summary>
          <code>{detail}</code>
        </details>
      )}
      <Button
        variant="secondary"

        disabled={retry.isPending}
        onClick={() => retry.mutate(jobId, { onSuccess: job => onRetried?.(job) })}
      >
        {retry.isPending ? COPY.retryBusy : COPY.retry}
      </Button>
      {retry.isError && (
        <p className={styles.alert} role="alert">
          {COPY.retryFailed}: {retry.error.message}
        </p>
      )}
    </div>
  );
}
