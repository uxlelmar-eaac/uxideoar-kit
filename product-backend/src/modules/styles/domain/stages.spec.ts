import {
  buildStagesProgress,
  isArtifactComplete,
  whatIsMissing,
  type StageArtifactRef,
  type StageJobSnapshot,
} from './stages';
import type { StyleStage } from './style-card';

const stages: StyleStage[] = [
  { name: 'Research', readyKey: 'research.md', phase: 'idea' },
  { name: 'Script', readyKey: 'script.md', phase: 'script' },
  { name: 'Narration', readyKey: 'narration.wav', phase: 'sound' },
  { name: 'Scenes', readyKey: 'scenes.json', phase: 'video' },
  { name: 'Final', readyKey: 'out/final.mp4', phase: 'video' },
  { name: 'Cover', readyKey: 'cover.png', phase: 'delivery' },
];

const art = (
  readyKey: string,
  kind: string,
  renderJobId?: string,
): StageArtifactRef => ({ readyKey, kind, renderJobId });

describe('isArtifactComplete', () => {
  const jobs = new Map<string, StageJobSnapshot>();

  it('rejects missing artifacts', () => {
    expect(isArtifactComplete(undefined, jobs)).toBe(false);
  });

  it('treats voice_pending as complete (TTS deferred to render)', () => {
    expect(
      isArtifactComplete(art('narration.wav', 'voice_pending'), jobs),
    ).toBe(true);
  });

  it('rejects other pending kinds', () => {
    expect(isArtifactComplete(art('cover.png', 'cover_pending'), jobs)).toBe(
      false,
    );
  });

  it('rejects render_job until the linked job succeeds', () => {
    jobs.set('j1', {
      id: 'j1',
      status: 'RUNNING',
      progress: 40,
      stage: 'frames',
    });
    expect(
      isArtifactComplete(art('out/final.mp4', 'render_job', 'j1'), jobs),
    ).toBe(false);

    jobs.set('j1', {
      id: 'j1',
      status: 'SUCCEEDED',
      progress: 100,
      stage: 'done',
    });
    expect(
      isArtifactComplete(art('out/final.mp4', 'render_job', 'j1'), jobs),
    ).toBe(true);
  });

  it('accepts plain markdown/json/video kinds', () => {
    expect(isArtifactComplete(art('script.md', 'markdown'), jobs)).toBe(true);
    expect(isArtifactComplete(art('out/final.mp4', 'video', 'j1'), jobs)).toBe(
      true,
    );
  });
});

describe('buildStagesProgress', () => {
  it('keeps Video current while render_job is running', () => {
    const artifacts = new Map<string, StageArtifactRef>([
      ['research.md', art('research.md', 'markdown')],
      ['script.md', art('script.md', 'markdown')],
      ['narration.wav', art('narration.wav', 'voice_pending')],
      ['scenes.json', art('scenes.json', 'json')],
      ['out/final.mp4', art('out/final.mp4', 'render_job', 'j1')],
      ['cover.png', art('cover.png', 'cover_pending', 'j1')],
    ]);
    const jobs = new Map<string, StageJobSnapshot>([
      [
        'j1',
        { id: 'j1', status: 'RUNNING', progress: 40, stage: 'frames' },
      ],
    ]);

    const progress = buildStagesProgress(stages, artifacts, jobs, {
      sessionRunning: false,
    });

    expect(progress.finished).toBe(false);
    expect(progress.hasActiveJob).toBe(true);
    expect(progress.stages[4].done).toBe(false);
    expect(progress.stages[4].status).toBe('running');
    expect(progress.stages[4].job?.progress).toBe(40);
    expect(progress.stages[5].done).toBe(false);
    expect(progress.current).toBe(4);
    expect(whatIsMissing(progress)).toMatch(/Rendering/);
  });

  it('marks finished when video and cover are real artifacts', () => {
    const artifacts = new Map<string, StageArtifactRef>([
      ['research.md', art('research.md', 'markdown')],
      ['script.md', art('script.md', 'markdown')],
      ['narration.wav', art('narration.wav', 'voice')],
      ['scenes.json', art('scenes.json', 'json')],
      ['out/final.mp4', art('out/final.mp4', 'video', 'j1')],
      ['cover.png', art('cover.png', 'image', 'j1')],
    ]);
    const jobs = new Map<string, StageJobSnapshot>([
      [
        'j1',
        { id: 'j1', status: 'SUCCEEDED', progress: 100, stage: 'done' },
      ],
    ]);

    const progress = buildStagesProgress(stages, artifacts, jobs);
    expect(progress.finished).toBe(true);
    expect(progress.hasActiveJob).toBe(false);
    expect(progress.stages.every((stage) => stage.done)).toBe(true);
  });

  it('marks session-running current stage as running', () => {
    const artifacts = new Map<string, StageArtifactRef>([
      ['research.md', art('research.md', 'markdown')],
    ]);
    const progress = buildStagesProgress(stages, artifacts, new Map(), {
      sessionRunning: true,
    });
    expect(progress.current).toBe(1);
    expect(progress.stages[1].status).toBe('running');
  });
});
