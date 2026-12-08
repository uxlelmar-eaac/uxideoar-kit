import {
  RENDER_ARTIFACT_KIND,
  RENDER_JOB_LIMITS,
  RENDER_JOB_STATUS,
  type RenderArtifact,
  type RenderJobSource,
  type RenderJobStatus,
} from './render-job.type';
import {
  RENDER_JOB_RULE_VIOLATION,
  RenderJobRuleViolationError,
  assertRenderJobCanSucceed,
  assertRenderJobFailureReason,
  assertRenderJobSourceIsRenderable,
  assertRenderJobTransition,
  canTransitionRenderJob,
  createQueuedRenderJob,
} from './render-job.rules';

const ALL_STATUSES: readonly RenderJobStatus[] = Object.values(RENDER_JOB_STATUS);

const VALID_TRANSITIONS: readonly [RenderJobStatus, RenderJobStatus][] = [
  [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.RUNNING],
  [RENDER_JOB_STATUS.QUEUED, RENDER_JOB_STATUS.CANCELLED],
  [RENDER_JOB_STATUS.RUNNING, RENDER_JOB_STATUS.SUCCEEDED],
  [RENDER_JOB_STATUS.RUNNING, RENDER_JOB_STATUS.FAILED],
  [RENDER_JOB_STATUS.RUNNING, RENDER_JOB_STATUS.CANCELLED],
  [RENDER_JOB_STATUS.FAILED, RENDER_JOB_STATUS.QUEUED],
  [RENDER_JOB_STATUS.FAILED, RENDER_JOB_STATUS.CANCELLED],
];

const isValidPair = (from: RenderJobStatus, to: RenderJobStatus): boolean =>
  VALID_TRANSITIONS.some(([validFrom, validTo]) => validFrom === from && validTo === to);

const renderableSource: RenderJobSource = {
  templateId: 'explainer-horizontal',
  scriptText: 'A software factory turns a request into a running service.',
  voiceEnabled: false,
  musicAssetId: null,
};

const videoArtifact: RenderArtifact = {
  kind: RENDER_ARTIFACT_KIND.VIDEO,
  relativePath: 'out/video.mp4',
  byteSize: 1024,
  checksumSha256: 'a'.repeat(64),
};

describe('render job transitions', () => {
  it.each(VALID_TRANSITIONS)('allows %s -> %s', (from, to) => {
    expect(canTransitionRenderJob(from, to)).toBe(true);
    expect(() => assertRenderJobTransition(from, to)).not.toThrow();
  });

  it.each(ALL_STATUSES.flatMap((from) => ALL_STATUSES.map((to) => [from, to] as const)))(
    'rejects %s -> %s when the domain does not allow it',
    (from, to) => {
      if (isValidPair(from, to)) {
        return;
      }
      expect(canTransitionRenderJob(from, to)).toBe(false);
      expect(() => assertRenderJobTransition(from, to)).toThrow(RenderJobRuleViolationError);
      expect(() => assertRenderJobTransition(from, to)).toThrow(
        RENDER_JOB_RULE_VIOLATION.INVALID_TRANSITION,
      );
    },
  );

  it('keeps SUCCEEDED and CANCELLED as terminal statuses', () => {
    expect(ALL_STATUSES.filter((to) => canTransitionRenderJob(RENDER_JOB_STATUS.SUCCEEDED, to))).toEqual([]);
    expect(ALL_STATUSES.filter((to) => canTransitionRenderJob(RENDER_JOB_STATUS.CANCELLED, to))).toEqual([]);
  });

  it('lets a failed job retry from the queue', () => {
    expect(canTransitionRenderJob(RENDER_JOB_STATUS.FAILED, RENDER_JOB_STATUS.QUEUED)).toBe(true);
  });
});

describe('render job source', () => {
  it('accepts a script with a template', () => {
    expect(() => assertRenderJobSourceIsRenderable(renderableSource)).not.toThrow();
  });

  it('rejects an empty template id', () => {
    expect(() => assertRenderJobSourceIsRenderable({ ...renderableSource, templateId: '   ' })).toThrow(
      RENDER_JOB_RULE_VIOLATION.EMPTY_TEMPLATE_ID,
    );
  });

  it('rejects an empty script', () => {
    expect(() => assertRenderJobSourceIsRenderable({ ...renderableSource, scriptText: '  ' })).toThrow(
      RENDER_JOB_RULE_VIOLATION.EMPTY_SCRIPT,
    );
  });

  it('rejects a script above the worker limit', () => {
    const tooLong = 'x'.repeat(RENDER_JOB_LIMITS.MAX_SCRIPT_CHARACTERS + 1);
    expect(() => assertRenderJobSourceIsRenderable({ ...renderableSource, scriptText: tooLong })).toThrow(
      RENDER_JOB_RULE_VIOLATION.SCRIPT_TOO_LONG,
    );
  });
});

describe('render job completion', () => {
  it('requires a video artifact to report success', () => {
    expect(() => assertRenderJobCanSucceed([])).toThrow(RENDER_JOB_RULE_VIOLATION.MISSING_VIDEO_ARTIFACT);
    expect(() => assertRenderJobCanSucceed([videoArtifact])).not.toThrow();
  });

  it('ignores supporting artifacts when deciding success', () => {
    const onlyThumbnail: RenderArtifact = { ...videoArtifact, kind: RENDER_ARTIFACT_KIND.THUMBNAIL };
    expect(() => assertRenderJobCanSucceed([onlyThumbnail])).toThrow(
      RENDER_JOB_RULE_VIOLATION.MISSING_VIDEO_ARTIFACT,
    );
  });
});

describe('render job failure reason', () => {
  it('rejects a missing reason', () => {
    expect(() => assertRenderJobFailureReason(null)).toThrow(RENDER_JOB_RULE_VIOLATION.FAILURE_REASON_REQUIRED);
    expect(() => assertRenderJobFailureReason('   ')).toThrow(RENDER_JOB_RULE_VIOLATION.FAILURE_REASON_REQUIRED);
  });

  it('rejects a reason above the stored limit', () => {
    const tooLong = 'e'.repeat(RENDER_JOB_LIMITS.MAX_FAILURE_REASON_CHARACTERS + 1);
    expect(() => assertRenderJobFailureReason(tooLong)).toThrow(RENDER_JOB_RULE_VIOLATION.FAILURE_REASON_TOO_LONG);
  });

  it('accepts a short reason', () => {
    expect(() => assertRenderJobFailureReason('ffmpeg exited with code 1')).not.toThrow();
  });
});

describe('createQueuedRenderJob', () => {
  it('borns queued, without artifacts and with both timestamps', () => {
    const job = createQueuedRenderJob({
      id: 'job-1',
      organizationId: null,
      source: renderableSource,
      nowIso: '2026-11-03T00:00:00.000Z',
    });

    expect(job.status).toBe(RENDER_JOB_STATUS.QUEUED);
    expect(job.artifacts).toEqual([]);
    expect(job.failureReason).toBeNull();
    expect(job.createdAt).toBe('2026-11-03T00:00:00.000Z');
    expect(job.updatedAt).toBe('2026-11-03T00:00:00.000Z');
  });

  it('refuses to build a job from an unusable script', () => {
    expect(() =>
      createQueuedRenderJob({
        id: 'job-2',
        organizationId: 'org-1',
        source: { ...renderableSource, scriptText: '' },
        nowIso: '2026-11-03T00:00:00.000Z',
      }),
    ).toThrow(RENDER_JOB_RULE_VIOLATION.EMPTY_SCRIPT);
  });
});
