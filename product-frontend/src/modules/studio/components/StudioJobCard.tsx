'use client';

import { Button, Chip } from '@/common/ui';
import { useEffect, useState } from 'react';
import {
  patchRenderSubtitles,
  reburnRenderSubtitles,
  renderArtifactUrl,
  type RenderJob,
  type RenderJobStatus,
} from '../api/render-jobs.api';
import type { StagesProgress } from '../api/styles.api';
import { useCancelRenderJobMutation } from '../hooks/useRenderJobs';
import {
  studioDeliveryChangeRequests as CHANGES,
  studioJobCardCopy as COPY,
} from '../i18n/studioJobCard.es';
import { projectCoverUrl } from '../lib/projectCoverUrl';
import styles from '../styles/StudioPreview.module.css';
import RenderFailure from './RenderFailure';
import SubtitleCuesEditor from './SubtitleCuesEditor';

const STATUS_LABEL: Record<RenderJobStatus, string> = {
  QUEUED: COPY.statusQueued,
  RUNNING: COPY.statusRunning,
  SUCCEEDED: COPY.statusSucceeded,
  FAILED: COPY.statusFailed,
  CANCELLED: COPY.statusCancelled,
};

interface LiveProgress {
  status: RenderJobStatus;
  progress: number;
  stage: string;
}

type QuickChangeId = keyof typeof CHANGES;

const QUICK_CHANGES: { id: QuickChangeId; label: string }[] = [
  { id: 'shorter', label: COPY.changeShorter },
  { id: 'changeMusic', label: COPY.changeMusic },
  { id: 'anotherVersion', label: COPY.changeVersion },
  { id: 'morePace', label: COPY.changePace },
  { id: 'changeEnding', label: COPY.changeEnding },
];

/**
 * Delivery surface for the watched job: status, failure, and Final actions.
 * Live % lives in Etapas (phase Video); SUCCEEDED shows cover + VIDEO + quick changes.
 */
export default function StudioJobCard({
  jobId,
  job,
  isWorking,
  liveProgress,
  agentBusy = false,
  onChangeRequest,
  onRetried,
  progress = null,
}: {
  jobId: string;
  job: RenderJob | undefined;
  isWorking: boolean;
  liveProgress: LiveProgress | null;
  agentBusy?: boolean;
  onChangeRequest?: (text: string) => Promise<void>;
  /** Called with the new job after a retry, so the studio follows it. */
  onRetried?: (jobId: string) => void;
  /** When set, Final prefers project cover.png over the watched job thumbnail. */
  progress?: StagesProgress | null;
}) {
  const [pendingChangeId, setPendingChangeId] = useState<QuickChangeId | null>(null);
  const [subtitleSrt, setSubtitleSrt] = useState('');
  const [subtitleBusy, setSubtitleBusy] = useState(false);
  const cancelMutation = useCancelRenderJobMutation();
  const hasSubtitles = job?.artifacts.some(artifact => artifact.kind === 'SUBTITLES');

  useEffect(() => {
    if (agentBusy || isWorking) setPendingChangeId(null);
  }, [agentBusy, isWorking]);

  useEffect(() => {
    if (job?.status !== 'SUCCEEDED' || !hasSubtitles) {
      setSubtitleSrt('');
      return;
    }
    let cancelled = false;
    void fetch(renderArtifactUrl(job.id, 'SUBTITLES'), {
      credentials: 'include',
    })
      .then(response => (response.ok ? response.text() : ''))
      .then(text => {
        if (!cancelled) setSubtitleSrt(text);
      })
      .catch(() => {
        if (!cancelled) setSubtitleSrt('');
      });
    return () => {
      cancelled = true;
    };
  }, [job?.id, job?.status, job?.updatedAt, hasSubtitles]);

  const coverSrc = job?.status === 'SUCCEEDED' ? projectCoverUrl(progress, job.id) : null;
  const changesLocked = agentBusy || isWorking || !!pendingChangeId;
  const canCancel = job?.status === 'QUEUED' || job?.status === 'RUNNING';

  async function requestChange(id: QuickChangeId) {
    if (!onChangeRequest || changesLocked) return;
    setPendingChangeId(id);
    try {
      await onChangeRequest(CHANGES[id]);
    } finally {
      setPendingChangeId(null);
    }
  }

  return (
    <article className={styles.job} aria-label={COPY.deliveryTitle}>
      <div className={styles.jobHead}>
        <span className={styles.status}>{job ? STATUS_LABEL[job.status] : COPY.statusLoading}</span>
        <code className={styles.jobId}>{jobId}</code>
        {canCancel && (
          <Button
            variant="secondary"

            disabled={cancelMutation.isPending}
            onClick={() => cancelMutation.mutate(jobId)}
          >
            {cancelMutation.isPending ? COPY.cancelBusy : COPY.cancelJob}
          </Button>
        )}
      </div>

      {isWorking && liveProgress && (
        <p className={styles.hint} role="status">
          {COPY.progressInEtapasHint}
        </p>
      )}

      {(job?.status === 'FAILED' || job?.status === 'CANCELLED') && (
        <RenderFailure
          failureReason={job.failureReason}
          jobId={job.id}
          onRetried={next => onRetried?.(next.id)}
          showReason={job.status === 'FAILED'}
        />
      )}

      {job?.status === 'SUCCEEDED' && (
        <div className={styles.videoWrap}>
          <p className={styles.deliveryTitle}>{COPY.deliveryTitle}</p>
          {coverSrc && <img alt={COPY.coverAlt} className={styles.deliveryCover} src={coverSrc} />}
          {/* Height is the constraint: 16:9, 9:16 and 1:1 all fit without
              overflowing the page, and the browser keeps the aspect. */}
          <video
            className={styles.video}
            controls
            key={job.updatedAt}
            playsInline
            preload="metadata"
            src={renderArtifactUrl(job.id, 'VIDEO')}
          />
          <div className={styles.deliveryActions}>
            <a className={styles.download} download href={renderArtifactUrl(job.id, 'VIDEO')}>
              {COPY.downloadVideo}
            </a>
            <a
              className={styles.download}
              href={renderArtifactUrl(job.id, 'VIDEO')}
              rel="noreferrer"
              target="_blank"
            >
              {COPY.openVideo}
            </a>
            <a className={styles.download} download href={renderArtifactUrl(job.id, 'SUBTITLES')}>
              {COPY.downloadSubtitles}
            </a>
          </div>
          {onChangeRequest && (
            <div className={styles.deliveryChanges}>
              <span className={styles.deliveryChangePrompt}>{COPY.changePrompt}</span>
              {QUICK_CHANGES.map(change => (
                <Chip
                  disabled={changesLocked}
                  key={change.id}
                  onClick={() => void requestChange(change.id)}
                  selected={pendingChangeId === change.id}
                >
                  {change.label}
                </Chip>
              ))}
              {(agentBusy || isWorking) && (
                <span className={styles.hint}>{COPY.changeBusyHint}</span>
              )}
            </div>
          )}
          {hasSubtitles && subtitleSrt && (
            <SubtitleCuesEditor
              busy={subtitleBusy}
              initialSrt={subtitleSrt}
              onReburn={async () => {
                setSubtitleBusy(true);
                try {
                  await reburnRenderSubtitles(job.id);
                } finally {
                  setSubtitleBusy(false);
                }
              }}
              onSave={async srt => {
                setSubtitleBusy(true);
                try {
                  await patchRenderSubtitles(job.id, srt);
                  setSubtitleSrt(srt);
                } finally {
                  setSubtitleBusy(false);
                }
              }}
            />
          )}
        </div>
      )}
    </article>
  );
}
