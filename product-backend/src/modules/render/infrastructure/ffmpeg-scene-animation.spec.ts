import { findRenderTemplate } from '../domain/render-template';
import type { SceneAnimation } from '../domain/scene-animation';
import { buildSceneFilterArgs } from './ffmpeg-scene-filters';
import {
  atmosphereFilter,
  buildLastFrameArgs,
  cameraMotion,
  clipFitFor,
  frameRateFilter,
  motionInterpolation,
  planSceneClips,
  type ClipPlan,
} from './ffmpeg-scene-motion';

const template = findRenderTemplate('explainer-horizontal')!;

const build = (params: {
  animation?: SceneAnimation | null;
  clipPlans?: (ClipPlan | null)[];
  seconds?: number[];
  narrationPath?: string | null;
}) =>
  buildSceneFilterArgs({
    backgrounds: { pathFor: () => '/data/assets/1/scene.png' },
    narrationPath: params.narrationPath ?? null,
    sceneSeconds: params.seconds ?? [2, 6, 6],
    scenes: [
      { index: 0, text: 'Portada', backgroundId: null },
      { index: 1, text: 'Uno', backgroundId: 7 },
      { index: 2, text: 'Dos', backgroundId: 8 },
    ],
    template,
    videoPath: '/data/render/job/video.mp4',
    animation: params.animation,
    clipPlans: params.clipPlans,
  });

const graphOf = (args: string[]) => args[args.indexOf('-filter_complex') + 1];

const ai: SceneAnimation = { mode: 'ai', providerId: null, intensity: 'media' };

describe('clipFitFor', () => {
  it('cuts clips longer than the scene', () => {
    expect(clipFitFor(5, 8)).toEqual({ kind: 'trim' });
    expect(clipFitFor(8, 8)).toEqual({ kind: 'trim' });
  });

  it('slows clips down up to one and a half times', () => {
    expect(clipFitFor(12, 8)).toEqual({ kind: 'slow', factor: 1.5 });
    expect(clipFitFor(10, 8)).toEqual({ kind: 'slow', factor: 1.25 });
  });

  it('holds the last frame for the rest past that', () => {
    expect(clipFitFor(20, 8)).toEqual({ kind: 'hold', seconds: 12 });
  });
});

describe('motion interpolation', () => {
  it('defaults to motion compensated and accepts the cheaper modes', () => {
    expect(motionInterpolation(undefined)).toBe('mci');
    expect(motionInterpolation('nope')).toBe('mci');
    expect(motionInterpolation(' Blend ')).toBe('blend');
    expect(motionInterpolation('off')).toBe('off');
  });

  it('builds the missing frames instead of repeating them', () => {
    expect(frameRateFilter('mci')).toBe(
      'minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc',
    );
    expect(frameRateFilter('blend')).toBe('minterpolate=fps=30:mi_mode=blend');
    expect(frameRateFilter('off')).toBe('fps=30');
  });
});

describe('cameraMotion eased', () => {
  it('keeps the classic push-in without an amplitude', () => {
    expect(cameraMotion('zoomIn', 'plano', 1280, 720, 5)).toContain(
      "z='min(1+0.0008*on",
    );
  });

  it('eases every move but keeps it travelling at the ends', () => {
    for (const motion of [
      'zoomIn',
      'zoomOut',
      'panLeft',
      'panRight',
      'drift',
      'pushPan',
    ] as const) {
      const filter = cameraMotion(motion, 'plano', 1280, 720, 5, 0.12);
      expect(filter).toContain(
        '(0.35*min(on/150\\,1)+0.65*(1-cos(PI*min(on/150\\,1)))/2)',
      );
      expect(filter).toContain(':d=1:s=1280x720:fps=30');
    }
  });

  it('eases the richer moves even on a plain render', () => {
    expect(cameraMotion('drift', 'plano', 1280, 720, 5)).toContain('cos(PI*');
    expect(cameraMotion('handheld', 'plano', 1280, 720, 5)).toContain(
      'sin(on/19)',
    );
  });

  it('keeps an explicit still still', () => {
    expect(cameraMotion('fijo', 'plano', 1280, 720, 5, 0.2)).toBe(
      'scale=1280:720,setsar=1',
    );
  });
});

describe('buildSceneFilterArgs animation', () => {
  it('renders as before without animation', () => {
    const graph = graphOf(build({ animation: null }));
    expect(graph).not.toContain('vignette');
    expect(graph).toContain(
      'scale=1280:720:force_original_aspect_ratio=decrease',
    );
    expect(graph).toContain('xfade=transition=fade:duration=0.4');
  });

  it('moves each still in the flow, at twice the frame, with atmosphere and longer crossfades', () => {
    const graph = graphOf(
      build({
        animation: { mode: 'local', providerId: null, intensity: 'media' },
      }),
    );
    expect(graph).toContain(
      'scale=2560:1440:force_original_aspect_ratio=decrease',
    );
    expect(graph).toContain(
      "vignette=angle='PI/5+0.04*sin(2*PI*t/5)':eval=frame",
    );
    expect(graph).toContain('noise=alls=6:allf=t');
    // Scene 1 pushes and pans, scene 2 drifts: both travel right.
    expect(graph).toContain("z='1.04+0.12*");
    expect(graph).toContain("x='(iw-iw/zoom)*(0.25+0.5*");
    expect(graph).toContain('duration=0.7');
  });

  it('cuts and slows AI shots, interpolating them to the output rate', () => {
    const args = build({
      animation: { mode: 'ai', providerId: 'grok', intensity: 'suave' },
      seconds: [2, 6, 12],
      clipPlans: [
        null,
        {
          shots: [{ path: '/clips/a.mp4', seconds: 8 }],
          fit: { kind: 'trim' },
          holdFrame: null,
        },
        {
          shots: [{ path: '/clips/b.mp4', seconds: 8 }],
          fit: { kind: 'slow', factor: 1.5 },
          holdFrame: null,
        },
      ],
    });
    const a = args.indexOf('/clips/a.mp4');
    expect(args.slice(a - 3, a + 1)).toEqual([
      '-t',
      '6.7',
      '-i',
      '/clips/a.mp4',
    ]);
    const b = args.indexOf('/clips/b.mp4');
    expect(args[b - 1]).toBe('-i');
    expect(args[b - 2]).not.toBe('12');
    const graph = graphOf(args);
    expect(graph).toContain(
      '[2:v]setpts=1.5*(PTS-STARTPTS),minterpolate=fps=30:mi_mode=mci:mc_mode=aobmc,scale=1280:720',
    );
    expect(graph).toContain(
      'tpad=stop_mode=clone:stop_duration=12.7,trim=duration=12.7',
    );
    // Clips move on their own: no atmosphere on them, only on the cover.
    expect(graph.match(/vignette=/g)).toHaveLength(1);
  });

  it('plays chained shots back to back and only reads what the scene needs', () => {
    const args = build({
      animation: ai,
      seconds: [2, 14, 6],
      clipPlans: [
        null,
        {
          shots: [
            { path: '/clips/s1.mp4', seconds: 9 },
            { path: '/clips/s2.mp4', seconds: 9 },
          ],
          fit: { kind: 'trim' },
          holdFrame: null,
        },
        null,
      ],
    });
    const second = args.indexOf('/clips/s2.mp4');
    expect(args.slice(second - 3, second + 1)).toEqual([
      '-t',
      '5.7',
      '-i',
      '/clips/s2.mp4',
    ]);
    const graph = graphOf(args);
    expect(graph).toContain(
      '[c1p0][c1p1]concat=n=2:v=1:a=0,tpad=stop_mode=clone:stop_duration=14',
    );
  });

  it('keeps moving on the last frame when the shots fall short', () => {
    const args = build({
      animation: ai,
      seconds: [2, 20, 6],
      clipPlans: [
        null,
        {
          shots: [{ path: '/clips/a.mp4', seconds: 8 }],
          fit: { kind: 'hold', seconds: 12 },
          holdFrame: '/job/last.png',
        },
        null,
      ],
    });
    const hold = args.indexOf('/job/last.png');
    expect(args.slice(hold - 7, hold + 1)).toEqual([
      '-loop',
      '1',
      '-framerate',
      '30',
      '-t',
      '12',
      '-i',
      '/job/last.png',
    ]);
    const graph = graphOf(args);
    expect(graph).toContain(
      '[2:v]scale=2560:1440:force_original_aspect_ratio=increase,crop=2560:1440,setsar=1,zoompan=',
    );
    expect(graph).toContain('[c1p0][c1p1]concat=n=2:v=1:a=0');
  });

  it('maps the narration after every scene input', () => {
    const args = build({
      animation: ai,
      seconds: [2, 14, 6],
      narrationPath: '/job/narration.wav',
      clipPlans: [
        null,
        {
          shots: [
            { path: '/clips/s1.mp4', seconds: 9 },
            { path: '/clips/s2.mp4', seconds: 9 },
          ],
          fit: { kind: 'trim' },
          holdFrame: null,
        },
        null,
      ],
    });
    expect(args).toEqual(expect.arrayContaining(['-map', '4:a']));
  });

  it('never maps the sound of a clip', () => {
    const args = build({
      animation: ai,
      clipPlans: [
        null,
        {
          shots: [{ path: '/clips/a.mp4', seconds: 8 }],
          fit: { kind: 'trim' },
          holdFrame: null,
        },
        null,
      ],
    });
    expect(args.join(' ')).not.toContain('1:a');
  });
});

describe('planSceneClips', () => {
  const scenes = [
    { index: 0, text: 'Portada', backgroundId: null },
    { index: 1, text: 'Uno', backgroundId: 100 },
    { index: 2, text: 'Dos', backgroundId: 7 },
  ];
  const lookup = {
    pathFor: (id: number) => `/assets/${id}.mp4`,
    clipSecondsFor: (id: number) => (id >= 100 ? 8 : null),
    clipChainFor: (id: number) => (id === 100 ? [100, 101] : null),
  };

  it('plans the chain of a scene and leaves stills alone', async () => {
    const run = jest.fn(() => Promise.resolve(undefined));
    const plans = await planSceneClips(scenes, [2, 14, 6], lookup, '/job', run);
    expect(plans[0]).toBeNull();
    expect(plans[2]).toBeNull();
    expect(plans[1]).toEqual({
      shots: [
        { path: '/assets/100.mp4', seconds: 8 },
        { path: '/assets/101.mp4', seconds: 8 },
      ],
      fit: { kind: 'trim' },
      holdFrame: null,
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('extracts the last frame once when the chain falls short', async () => {
    const run = jest.fn(() => Promise.resolve(undefined));
    const plans = await planSceneClips(scenes, [2, 30, 6], lookup, '/job', run);
    expect(plans[1]!.fit).toEqual({ kind: 'hold', seconds: 14 });
    expect(plans[1]!.holdFrame).toBe('/job/clip-101-last.png');
    expect(run).toHaveBeenCalledWith(
      'ffmpeg',
      buildLastFrameArgs('/assets/101.mp4', '/job/clip-101-last.png'),
    );
  });
});

describe('atmosphere and last frame', () => {
  it('adds grain from media up', () => {
    expect(atmosphereFilter('suave')).not.toContain('noise');
    expect(atmosphereFilter('alta')).toContain('noise=alls=10');
  });

  it('keeps the final frame of a clip, without sound', () => {
    const args = buildLastFrameArgs('/in.mp4', '/out.png');
    expect(args.slice(0, 5)).toEqual(['-y', '-sseof', '-0.5', '-i', '/in.mp4']);
    expect(args).toContain('-an');
    expect(args[args.length - 1]).toBe('/out.png');
  });
});
