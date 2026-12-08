/**
 * Stage progress (Sloth-inspired checklist).
 * An unfinished stage with a later finished stage is skipped (except last video
 * stage and the absolute last stage).
 */

import type { StylePhase, StyleStage } from './style-card';

export type StageStatus =
  | 'pending'
  | 'running'
  | 'waiting'
  | 'done'
  | 'skipped';

export interface StageJobSnapshot {
  readonly id: string;
  readonly status: string;
  readonly progress: number;
  readonly stage: string;
}

/** Artifact row used to decide whether a readyKey is honestly complete. */
export interface StageArtifactRef {
  readonly readyKey: string;
  readonly kind: string;
  readonly renderJobId?: string | null;
}

export interface StageProgress extends StyleStage {
  readonly done: boolean;
  readonly status: StageStatus;
  readonly job: StageJobSnapshot | null;
}

export interface StagesProgress {
  readonly stages: readonly StageProgress[];
  /** Index of the current stage, or -1 when finished. */
  readonly current: number;
  readonly isSkipped: (index: number) => boolean;
  readonly finished: boolean;
  readonly activeWait: string | null;
  /** True when any linked render job is still QUEUED or RUNNING. */
  readonly hasActiveJob: boolean;
}

export function currentStageIndex(stages: readonly StageProgress[]): {
  current: number;
  isSkipped: (i: number) => boolean;
} {
  const finalVideo = (() => {
    let last = -1;
    for (let i = 0; i < stages.length; i += 1) {
      if (stages[i].phase === 'video') last = i;
    }
    return last;
  })();

  const isSkipped = (i: number): boolean =>
    i !== finalVideo &&
    i !== stages.length - 1 &&
    !stages[i].done &&
    stages.slice(i + 1).some((stage) => stage.done);

  const current = stages.findIndex(
    (stage, i) => !stage.done && !isSkipped(i),
  );
  return { current, isSkipped };
}

/**
 * Honest completion: pending placeholders are incomplete; a queued render_job
 * is incomplete until SUCCEEDED. voice_pending means TTS is scheduled at render
 * time, so the Sound decision is satisfied and the pipeline can continue.
 */
export function isArtifactComplete(
  artifact: StageArtifactRef | undefined,
  jobs: ReadonlyMap<string, StageJobSnapshot>,
): boolean {
  if (!artifact) return false;
  if (artifact.kind === 'voice_pending') return true;
  if (artifact.kind.endsWith('_pending')) return false;
  if (artifact.kind === 'render_job') {
    const jobId = artifact.renderJobId;
    if (!jobId) return false;
    return jobs.get(jobId)?.status === 'SUCCEEDED';
  }
  return true;
}

export function jobForArtifact(
  artifact: StageArtifactRef | undefined,
  jobs: ReadonlyMap<string, StageJobSnapshot>,
): StageJobSnapshot | null {
  if (!artifact?.renderJobId) return null;
  return jobs.get(artifact.renderJobId) ?? null;
}

function deriveStatus(input: {
  done: boolean;
  skipped: boolean;
  isCurrent: boolean;
  waitHint?: string;
  job: StageJobSnapshot | null;
  sessionRunning: boolean;
}): StageStatus {
  if (input.done) return 'done';
  if (input.skipped) return 'skipped';
  if (!input.isCurrent) return 'pending';
  if (input.waitHint) return 'waiting';
  if (
    input.job &&
    (input.job.status === 'QUEUED' || input.job.status === 'RUNNING')
  ) {
    return 'running';
  }
  if (input.sessionRunning) return 'running';
  return 'pending';
}

export function buildStagesProgress(
  stages: readonly StyleStage[],
  artifacts: ReadonlyMap<string, StageArtifactRef>,
  jobs: ReadonlyMap<string, StageJobSnapshot> = new Map(),
  options: { sessionRunning?: boolean } = {},
): StagesProgress {
  const sessionRunning = options.sessionRunning === true;
  const withDone: Array<
    StyleStage & { done: boolean; job: StageJobSnapshot | null }
  > = stages.map((stage) => {
    const artifact = artifacts.get(stage.readyKey);
    return {
      ...stage,
      done: isArtifactComplete(artifact, jobs),
      job: jobForArtifact(artifact, jobs),
    };
  });

  const { current, isSkipped } = currentStageIndex(
    withDone.map((stage) => ({
      ...stage,
      status: 'pending' as StageStatus,
      job: stage.job,
    })),
  );

  const enriched: StageProgress[] = withDone.map((stage, index) => {
    const skipped = isSkipped(index);
    const isCurrent = index === current;
    const status = deriveStatus({
      done: stage.done,
      skipped,
      isCurrent,
      waitHint: stage.waitHint,
      job: stage.job,
      sessionRunning,
    });
    return {
      ...stage,
      status,
      job: stage.job,
    };
  });

  const currentStage = current >= 0 ? enriched[current] : null;
  const hasActiveJob = [...jobs.values()].some(
    (job) => job.status === 'QUEUED' || job.status === 'RUNNING',
  );

  return {
    stages: enriched,
    current,
    isSkipped,
    finished: current < 0,
    activeWait:
      currentStage && !currentStage.done && currentStage.waitHint
        ? currentStage.waitHint
        : null,
    hasActiveJob,
  };
}

/** @deprecated Prefer artifact map + jobs. Kept for simple readyKey-only callers. */
export function buildStagesProgressFromKeys(
  stages: readonly StyleStage[],
  readyKeys: ReadonlySet<string>,
): StagesProgress {
  const artifacts = new Map<string, StageArtifactRef>();
  for (const key of readyKeys) {
    artifacts.set(key, { readyKey: key, kind: 'markdown' });
  }
  return buildStagesProgress(stages, artifacts);
}

/** What still blocks auto-continue. */
export function whatIsMissing(progress: StagesProgress): string | null {
  if (progress.finished) return null;
  if (progress.activeWait) return progress.activeWait;
  const stage = progress.stages[progress.current];
  if (!stage) return null;
  if (
    stage.job &&
    (stage.job.status === 'QUEUED' || stage.job.status === 'RUNNING')
  ) {
    return `Rendering: ${stage.job.stage} (${stage.job.progress}%)`;
  }
  return `Missing: ${stage.name}`;
}

export function groupByPhase(
  stages: readonly StageProgress[],
): Record<StylePhase, StageProgress[]> {
  const groups: Record<StylePhase, StageProgress[]> = {
    idea: [],
    script: [],
    sound: [],
    video: [],
    delivery: [],
  };
  for (const stage of stages) {
    groups[stage.phase].push(stage);
  }
  return groups;
}

/** JSON-safe progress for HTTP (no functions). */
export interface StagesProgressDto {
  readonly stages: readonly StageProgress[];
  readonly current: number;
  readonly finished: boolean;
  readonly activeWait: string | null;
  readonly hasActiveJob: boolean;
}

export function toStagesProgressDto(
  progress: StagesProgress,
): StagesProgressDto {
  return {
    stages: progress.stages,
    current: progress.current,
    finished: progress.finished,
    activeWait: progress.activeWait,
    hasActiveJob: progress.hasActiveJob,
  };
}
