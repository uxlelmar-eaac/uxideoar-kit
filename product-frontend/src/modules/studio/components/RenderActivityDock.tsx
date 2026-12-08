'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { HiChevronDown, HiChevronUp, HiOutlineFilm } from 'react-icons/hi2';
import { Button, Progress, ToastProvider, useToast } from '@/common/ui';
import { listRenderJobs, type RenderJob, type RenderJobStatus } from '../api/render-jobs.api';
import { renderActivityCopy as COPY } from '../i18n/renderFailure.es';
import { renderStageLabel } from '../lib/renderStageLabel';
import styles from '../styles/RenderActivityDock.module.css';

/** Under the `render-jobs` prefix, so retry and cancel invalidations refresh it too. */
const ACTIVE_RENDER_JOBS_KEY = ['render-jobs', 'active'] as const;
const RECENT_JOBS_LIMIT = 20;
/** Fast while something renders; slow otherwise, to notice renders queued from any screen. */
const POLL_WHILE_RENDERING_MS = 3_000;
const POLL_WHILE_IDLE_MS = 15_000;
const TITLE_MAX_CHARS = 48;

const isOpenStatus = (status: RenderJobStatus): boolean => status === 'QUEUED' || status === 'RUNNING';

const renderPageHref = (job: RenderJob): string =>
  job.videoId ? `/app/studio/videos/${job.videoId}?vista=render` : '/app/studio/videos';

const jobTitle = (job: RenderJob): string => {
  const firstLine = job.source.scriptText.trim().split('\n')[0] ?? '';
  if (!firstLine) return COPY.untitled;
  return firstLine.length > TITLE_MAX_CHARS ? `${firstLine.slice(0, TITLE_MAX_CHARS - 1)}…` : firstLine;
};

/** Renders that closed since the previous poll, among those this tab saw open. */
export const jobsClosedSince = (
  previouslyOpenIds: ReadonlySet<string>,
  jobs: readonly RenderJob[],
): RenderJob[] => jobs.filter((job) => previouslyOpenIds.has(job.id) && !isOpenStatus(job.status));

function useActiveRenderJobs(): RenderJob[] {
  const query = useQuery({
    queryKey: ACTIVE_RENDER_JOBS_KEY,
    queryFn: () => listRenderJobs({ limit: RECENT_JOBS_LIMIT }),
    refetchInterval: (current) =>
      current.state.data?.jobs.some((job) => isOpenStatus(job.status)) ? POLL_WHILE_RENDERING_MS : POLL_WHILE_IDLE_MS,
    refetchIntervalInBackground: true,
    retry: false,
  });
  const jobs = query.data?.jobs ?? [];
  const toast = useToast();
  const router = useRouter();
  const openIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!query.data) return;
    const current = query.data.jobs;
    const previous = openIdsRef.current;
    openIdsRef.current = new Set(current.filter((job) => isOpenStatus(job.status)).map((job) => job.id));
    // The first answer only sets the baseline: renders closed before the page loaded are old news.
    if (previous === null) return;
    const closed = jobsClosedSince(previous, current).filter((job) => job.status !== 'CANCELLED');
    const last = closed.at(-1);
    if (!last) return;
    toast.show({
      message: last.status === 'SUCCEEDED' ? COPY.succeeded : COPY.failed,
      actionLabel: COPY.view,
      onAction: () => router.push(renderPageHref(last)),
      timeoutMs: 8_000,
    });
  }, [query.data, toast, router]);

  return jobs.filter((job) => isOpenStatus(job.status));
}

function RenderActivityPanel() {
  const active = useActiveRenderJobs();
  const [isExpanded, setIsExpanded] = useState(false);
  if (active.length === 0) return null;

  const running = active.filter((job) => job.status === 'RUNNING');
  const averagePercent = running.length
    ? Math.round(running.reduce((sum, job) => sum + job.progress, 0) / running.length)
    : 0;
  const summary = running.length ? COPY.summary(running.length, averagePercent) : COPY.queuedSummary(active.length);

  return (
    <aside className={styles.dock} aria-label={COPY.regionLabel}>
      {isExpanded && (
        <ul className={styles.list}>
          {active.map((job) => (
            <li key={job.id} className={styles.item}>
              <div className={styles.itemHead}>
                <strong className={styles.itemTitle}>{jobTitle(job)}</strong>
                <Link className={styles.itemLink} href={renderPageHref(job)}>
                  {COPY.open}
                </Link>
              </div>
              <Progress value={job.progress} showLabel label={renderStageLabel(job.stage, COPY.stages)} />
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="ghost"
        className={styles.pill}
        aria-expanded={isExpanded}
        aria-label={isExpanded ? COPY.collapse : COPY.expand}
        onClick={() => setIsExpanded((value) => !value)}
      >
        <HiOutlineFilm aria-hidden className={styles.pillIcon} />
        <span className={styles.pillText}>{summary}</span>
        {isExpanded ? <HiChevronDown aria-hidden /> : <HiChevronUp aria-hidden />}
        <span className={styles.pillBar} style={{ width: `${averagePercent}%` }} aria-hidden />
      </Button>
    </aside>
  );
}

/**
 * Renders run on the server, so leaving the video screen never stops them.
 * This keeps their progress in sight from every section of the app panel and
 * says when one finishes or fails.
 */
export default function RenderActivityDock() {
  return (
    <ToastProvider>
      <RenderActivityPanel />
    </ToastProvider>
  );
}
