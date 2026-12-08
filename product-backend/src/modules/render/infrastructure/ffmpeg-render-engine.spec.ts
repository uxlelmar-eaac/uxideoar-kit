import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RENDER_ARTIFACT_KIND, RENDER_JOB_STATUS, narrationVoiceOrDefault, type RenderJob } from '../domain/render-job.type';
import type { VoiceEngine } from './edge-tts.voice-engine';
import { FfmpegRenderEngine, buildSubtitleFile, distributeSceneSeconds, estimateDurationSeconds, wrapScriptForFrame } from './ffmpeg-render-engine';
import { joinSceneVideo } from './ffmpeg-scene-filters';

const job: RenderJob = {
  id: 'job-voice',
  organizationId: null,
  scenes: null,
  ownerId: 1,
  status: RENDER_JOB_STATUS.RUNNING,
  source: { templateId: 'explainer-horizontal', scriptText: 'Un guion con voz propia.', voiceEnabled: false, musicAssetId: null },
  styleId: null,
  studioProjectId: null,
  artifacts: [],
  failureReason: null,
  progress: 0,
  stage: 'queued',
  createdAt: '2026-11-03T00:00:00.000Z',
  updatedAt: '2026-11-03T00:00:00.000Z',
};

/** The manifest fields these tests read. */
interface Manifest {
  narration: unknown;
  durationSeconds: number;
}

describe('FfmpegRenderEngine', () => {
  let workspace: string;

  beforeEach(async () => {
    workspace = await mkdtemp(join(tmpdir(), 'uxideoar-render-'));
  });

  afterEach(async () => {
    await rm(workspace, { recursive: true, force: true });
  });

  /** Stands in for ffmpeg: writes the output file the engine then measures. */
  const runnerWriting = (calls: Array<{ command: string; args: readonly string[] }>) => {
    return async (command: string, args: readonly string[]): Promise<void> => {
      calls.push({ command, args });
      const target = args[args.length - 1];
      await writeFile(target, 'fake-media-bytes');
    };
  };

  it('renders a silent video when voice is off', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const engine = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });

    const artifacts = await engine.render(job);

    // Scenes into the clean base, the cover from it, then the subtitle pass last.
    expect(calls).toHaveLength(3);
    expect(calls[0].args.join(' ')).not.toContain('subtitles=');
    expect(calls[0].args.at(-1)).toBe(
      join(workspace, job.id, 'video.base.mp4'),
    );
    expect(calls[0].args.join(' ')).toContain('zoompan=');
    expect(calls[0].args.join(' ')).toContain('xfade=transition=fade:duration=0.4');
    expect(calls[0].args).not.toContain('-c:a');
    expect(calls[1].args.join(' ')).toContain('thumbnail.png');
    expect(calls[2].args.join(' ')).toContain('subtitles.ass');
    expect(calls[2].args.at(-1)).toBe(join(workspace, job.id, 'video.mp4'));
    expect(artifacts.map((artifact) => artifact.kind)).toEqual([
      RENDER_ARTIFACT_KIND.VIDEO,
      RENDER_ARTIFACT_KIND.THUMBNAIL,
      RENDER_ARTIFACT_KIND.SUBTITLES,
      RENDER_ARTIFACT_KIND.MANIFEST,
      RENDER_ARTIFACT_KIND.VIDEO_BASE,
    ]);

    const manifest = JSON.parse(
      await readFile(join(workspace, job.id, 'manifest.json'), 'utf8'),
    ) as Manifest;
    expect(manifest.narration).toBeNull();
    expect(manifest.durationSeconds).toBe(estimateDurationSeconds(job.source.scriptText) + 2);
    const srt = await readFile(join(workspace, job.id, 'subtitles.srt'), 'utf8');
    expect(srt.startsWith('1\n00:00:00,000 --> 00:00:02,000\nUn guion con voz propia.')).toBe(true);
  });

  it('drops the push-in for fijo and paints a lower bar for barra', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const engine = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });

    await engine.render({ ...job, id: 'job-fijo', source: { ...job.source, lookId: 'fijo' } });
    expect(calls[0].args.join(' ')).not.toContain('zoompan=');

    calls.length = 0;
    await engine.render({ ...job, id: 'job-barra', source: { ...job.source, lookId: 'barra' } });
    const args = calls[0].args.join(' ');
    expect(args).toContain('drawbox=');
  });

  it('desaturates mono and warms calido without dropping the push-in', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const engine = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });

    await engine.render({ ...job, id: 'job-mono', source: { ...job.source, lookId: 'mono' } });
    expect(calls[0].args.join(' ')).toContain('hue=s=0');
    expect(calls[0].args.join(' ')).toContain('zoompan=');

    calls.length = 0;
    await engine.render({ ...job, id: 'job-calido', source: { ...job.source, lookId: 'calido' } });
    expect(calls[0].args.join(' ')).toContain('colorbalance=');
  });

  it('synthesises the narration and muxes it when voice is on', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const synthesize = jest.fn(async ({ outputPath }: { outputPath: string }) => {
      await writeFile(outputPath, 'fake-audio');
      return { audioPath: outputPath, durationSeconds: 12.4, voiceId: 'es-MX-DaliaNeural' };
    });
    const voiceEngine = { synthesize } as unknown as VoiceEngine;

    const engine = new FfmpegRenderEngine(voiceEngine).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });

    await engine.render({
      ...job,
      source: { ...job.source, voiceEnabled: true, voiceId: 'es-MX-DaliaNeural' },
    });

    expect(synthesize).toHaveBeenCalledWith(
      expect.objectContaining({ text: job.source.scriptText, voiceId: 'es-MX-DaliaNeural' }),
    );
    const ffmpegArgs = calls[0].args.join(' ');
    expect(ffmpegArgs).toContain('narration.mp3');
    expect(ffmpegArgs).toContain('-c:a aac');

    const manifest = JSON.parse(
      await readFile(join(workspace, job.id, 'manifest.json'), 'utf8'),
    ) as Manifest;
    // The cover card plays under the first words: the video lasts what the voice lasts.
    expect(manifest.durationSeconds).toBe(13);
    expect(manifest.narration).toEqual({ voiceId: 'es-MX-DaliaNeural', durationSeconds: 12.4 });
  });

  it('muxes an uploaded narration and does not synthesise', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const synthesize = jest.fn();
    const own = join(workspace, 'own.wav');
    await writeFile(own, 'fake-audio');
    const engine = new FfmpegRenderEngine({ synthesize }).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
      probeDuration: () => Promise.resolve(4),
    });

    await engine.render(
      { ...job, id: 'job-upload', source: { ...job.source, voiceEnabled: true } },
      undefined,
      undefined,
      null,
      own,
    );

    expect(synthesize).not.toHaveBeenCalled();
    expect(calls[0].args.join(' ')).toContain('own.wav');
    const manifest = JSON.parse(await readFile(join(workspace, 'job-upload', 'manifest.json'), 'utf8')) as Manifest;
    expect(manifest.narration).toEqual({ voiceId: 'uploaded', durationSeconds: 4 });
    expect(manifest.durationSeconds).toBe(4);
  });

  it('ducks the music while narration is present and leaves it flat without voice', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const music = join(workspace, 'bed.mp3');
    await writeFile(music, 'fake-music');
    const synthesize = jest.fn(async ({ outputPath }: { outputPath: string }) => {
      await writeFile(outputPath, 'fake-audio');
      return { audioPath: outputPath, durationSeconds: 4, voiceId: 'es-MX-JorgeNeural' };
    });
    const withVoice = new FfmpegRenderEngine({ synthesize }).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });
    await withVoice.render(
      { ...job, id: 'job-duck', source: { ...job.source, voiceEnabled: true } },
      undefined,
      undefined,
      music,
    );
    expect(calls[0].args.join(' ')).toContain('sidechaincompress');

    calls.length = 0;
    const silent = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });
    await silent.render({ ...job, id: 'job-bed' }, undefined, undefined, music);
    const flat = calls[0].args.join(' ');
    expect(flat).not.toContain('sidechaincompress');
    expect(flat).toContain('volume=0.22');
  });

  it('burns each scene cue in the final pass and still writes the srt', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const engine = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });
    const scenes = [
      { index: 0, text: 'Primera.', backgroundId: null },
      { index: 1, text: 'Segunda.', backgroundId: null },
    ];

    const artifacts = await engine.render({ ...job, id: 'job-cues', scenes });

    const ffmpegArgs = calls[0].args.join(' ');
    expect(ffmpegArgs).toContain('zoompan=');
    expect(ffmpegArgs).toContain('xfade=transition=fade:duration=0.4');
    expect(ffmpegArgs).not.toContain('drawtext');
    const ass = await readFile(
      join(workspace, 'job-cues', 'subtitles.ass'),
      'utf8',
    );
    expect(ass).toContain('Primera.');
    expect(ass).toContain('Segunda.');
    expect(artifacts.map((artifact) => artifact.kind)).toContain(RENDER_ARTIFACT_KIND.SUBTITLES);
    const srt = await readFile(join(workspace, 'job-cues', 'subtitles.srt'), 'utf8');
    expect(srt).toContain('Primera.');
    expect(srt).toContain('Segunda.');
  });

  it('stays silent when voice is asked for but no engine is wired', async () => {
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const engine = new FfmpegRenderEngine(null).configure({
      workspaceRoot: workspace,
      runProcess: runnerWriting(calls),
    });

    await engine.render({ ...job, source: { ...job.source, voiceEnabled: true } });

    expect(calls[0].args).not.toContain('-c:a');
  });
});

describe('narrationVoiceOrDefault', () => {
  it('keeps a catalog voice and drops anything else', () => {
    expect(narrationVoiceOrDefault('es-MX-DaliaNeural', 'es-MX-JorgeNeural')).toBe('es-MX-DaliaNeural');
    expect(narrationVoiceOrDefault('not-a-voice', 'es-MX-JorgeNeural')).toBe('es-MX-JorgeNeural');
    expect(narrationVoiceOrDefault(null, 'es-MX-JorgeNeural')).toBe('es-MX-JorgeNeural');
  });
});

describe('joinSceneVideo', () => {
  it('skips the fade when a scene is shorter than it', () => {
    expect(joinSceneVideo([0.2, 0.2]).join(' ')).not.toContain('xfade=');
    expect(joinSceneVideo([2, 3]).join(' ')).toContain('xfade=transition=fade:duration=0.4');
  });
});

describe('wrapScriptForFrame', () => {
  it('keeps every word and never exceeds the line budget', () => {
    const script = 'palabra '.repeat(40).trim();
    const lines = wrapScriptForFrame(script).split('\n');

    expect(lines.every((line) => line.length <= 42)).toBe(true);
    expect(lines.length).toBeLessThanOrEqual(13);
    expect(lines.join(' ').split(/\s+/)).toHaveLength(40);
  });
});

describe('distributeSceneSeconds', () => {
  const scenes = [
    { index: 0, text: 'Corto.', backgroundId: null },
    { index: 1, text: 'Una escena bastante más larga que la anterior.', backgroundId: null },
  ];

  it('gives more time to the longer scene and never less than a second', () => {
    const seconds = distributeSceneSeconds(scenes, 12);
    expect(seconds).toHaveLength(2);
    expect(seconds[0]).toBeGreaterThanOrEqual(1);
    expect(seconds[1]).toBeGreaterThan(seconds[0]);
  });

  it('keeps an explicit duration instead of splitting that scene by text', () => {
    expect(
      distributeSceneSeconds([{ ...scenes[0], durationSeconds: 7 }, scenes[1]], 12)[0],
    ).toBe(7);
  });

  it('adds up to the total duration', () => {
    expect(distributeSceneSeconds(scenes, 12).reduce((sum, value) => sum + value, 0)).toBe(12);
    expect(distributeSceneSeconds(scenes, 7).reduce((sum, value) => sum + value, 0)).toBe(7);
  });

  it('returns nothing for an empty storyboard', () => {
    expect(distributeSceneSeconds([], 10)).toEqual([]);
  });
});

describe('buildSubtitleFile', () => {
  it('writes one SubRip cue per scene, back to back', () => {
    const scenes = [
      { index: 0, text: 'Primera.', backgroundId: null },
      { index: 1, text: 'Segunda.', backgroundId: null },
    ];
    const srt = buildSubtitleFile(scenes, [3, 4]);
    expect(srt).toContain('1\n00:00:00,000 --> 00:00:03,000\nPrimera.');
    expect(srt).toContain('2\n00:00:03,000 --> 00:00:07,000\nSegunda.');
  });
});
