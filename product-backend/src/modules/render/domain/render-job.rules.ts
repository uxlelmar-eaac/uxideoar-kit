import {
  RENDER_ARTIFACT_KIND,
  RENDER_JOB_LIMITS,
  RENDER_JOB_STATUS,
  type RenderArtifact,
  type RenderJob,
  type RenderJobSource,
  type RenderJobStatus,
} from './render-job.type';
import { buildStoryboard, type RenderScene } from './render-storyboard';

/** Why the domain refused an operation. Stable codes, safe to map to messages. */
export const RENDER_JOB_RULE_VIOLATION = {
  INVALID_TRANSITION: 'INVALID_TRANSITION',
  EMPTY_TEMPLATE_ID: 'EMPTY_TEMPLATE_ID',
  EMPTY_SCRIPT: 'EMPTY_SCRIPT',
  SCRIPT_TOO_LONG: 'SCRIPT_TOO_LONG',
  FAILURE_REASON_REQUIRED: 'FAILURE_REASON_REQUIRED',
  FAILURE_REASON_TOO_LONG: 'FAILURE_REASON_TOO_LONG',
  MISSING_VIDEO_ARTIFACT: 'MISSING_VIDEO_ARTIFACT',
} as const;

export type RenderJobRuleViolationCode =
  (typeof RENDER_JOB_RULE_VIOLATION)[keyof typeof RENDER_JOB_RULE_VIOLATION];

export class RenderJobRuleViolationError extends Error {
  constructor(
    readonly code: RenderJobRuleViolationCode,
    readonly detail: string,
  ) {
    super(`${code}: ${detail}`);
    this.name = 'RenderJobRuleViolationError';
  }
}

/**
 * Every move a job may make. A job only goes forward, except `FAILED`, which may
 * return to `QUEUED` because retrying a failed render is expected.
 */
const ALLOWED_TRANSITIONS: Readonly<Record<RenderJobStatus, readonly RenderJobStatus[]>> = {
  [RENDER_JOB_STATUS.QUEUED]: [RENDER_JOB_STATUS.RUNNING, RENDER_JOB_STATUS.CANCELLED],
  [RENDER_JOB_STATUS.RUNNING]: [
    RENDER_JOB_STATUS.SUCCEEDED,
    RENDER_JOB_STATUS.FAILED,
    RENDER_JOB_STATUS.CANCELLED,
  ],
  [RENDER_JOB_STATUS.SUCCEEDED]: [],
  [RENDER_JOB_STATUS.FAILED]: [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.CANCELLED],
  [RENDER_JOB_STATUS.CANCELLED]: [],
};

export const canTransitionRenderJob = (from: RenderJobStatus, to: RenderJobStatus): boolean =>
  ALLOWED_TRANSITIONS[from].includes(to);

export const assertRenderJobTransition = (from: RenderJobStatus, to: RenderJobStatus): void => {
  if (!canTransitionRenderJob(from, to)) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.INVALID_TRANSITION,
      `${from} cannot move to ${to}`,
    );
  }
};

/** A script must exist and stay within the bound the worker can handle. */
export const assertRenderJobSourceIsRenderable = (source: RenderJobSource): void => {
  if (source.templateId.trim().length === 0) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.EMPTY_TEMPLATE_ID,
      'templateId is required to pick a scene template',
    );
  }
  const scriptLength = source.scriptText.trim().length;
  if (scriptLength === 0) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.EMPTY_SCRIPT,
      'scriptText is required: a render without a script has nothing to show',
    );
  }
  if (source.scriptText.length > RENDER_JOB_LIMITS.MAX_SCRIPT_CHARACTERS) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.SCRIPT_TOO_LONG,
      `scriptText has ${source.scriptText.length} characters, limit is ${RENDER_JOB_LIMITS.MAX_SCRIPT_CHARACTERS}`,
    );
  }
};

/** A job cannot report success without the deliverable it promised. */
export const assertRenderJobCanSucceed = (artifacts: readonly RenderArtifact[]): void => {
  const hasVideo = artifacts.some((artifact) => artifact.kind === RENDER_ARTIFACT_KIND.VIDEO);
  if (!hasVideo) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.MISSING_VIDEO_ARTIFACT,
      'a successful job needs at least one VIDEO artifact',
    );
  }
};

/** A failure always explains itself; an empty reason hides the cause from the operator. */
export const assertRenderJobFailureReason = (failureReason: string | null): void => {
  if (failureReason === null || failureReason.trim().length === 0) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.FAILURE_REASON_REQUIRED,
      'a failed job needs a reason',
    );
  }
  if (failureReason.length > RENDER_JOB_LIMITS.MAX_FAILURE_REASON_CHARACTERS) {
    throw new RenderJobRuleViolationError(
      RENDER_JOB_RULE_VIOLATION.FAILURE_REASON_TOO_LONG,
      `failureReason has ${failureReason.length} characters, limit is ${RENDER_JOB_LIMITS.MAX_FAILURE_REASON_CHARACTERS}`,
    );
  }
};

export interface CreateQueuedRenderJobInput {
  readonly id: string;
  readonly organizationId: string | null;
  readonly source: RenderJobSource;
  readonly scenes?: readonly RenderScene[];
  readonly styleId?: string | null;
  readonly studioProjectId?: string | null;
  readonly videoId?: string | null;
  readonly cutId?: string | null;
  readonly nowIso: string;
}

/** Builds the only status a job can be born in: waiting for a worker. */
export const createQueuedRenderJob = (input: CreateQueuedRenderJobInput): RenderJob => {
  assertRenderJobSourceIsRenderable(input.source);
  return {
    id: input.id,
    organizationId: input.organizationId,
    // El dueño se estampa al persistir, desde la sesión que pidió el trabajo.
    ownerId: null,
    status: RENDER_JOB_STATUS.QUEUED,
    source: input.source,
    styleId: input.styleId ?? null,
    studioProjectId: input.studioProjectId ?? null,
    ...(input.videoId ? { videoId: input.videoId } : {}),
    ...(input.cutId ? { cutId: input.cutId } : {}),
    scenes: input.scenes ?? buildStoryboard(input.source.scriptText).scenes,
    artifacts: [],
    failureReason: null,
    progress: 0,
    stage: 'queued',
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
  };
};
