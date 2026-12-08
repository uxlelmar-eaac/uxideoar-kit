import { findRenderTemplate } from '../domain/render-template';
import { visualStyleOrNull } from '../domain/visual-style';
import { buildSceneFilterArgs } from './ffmpeg-scene-filters';

const template = findRenderTemplate('explainer-horizontal')!;

const argsFor = (
  look: string,
  backgroundId: number | null,
  visualStyleId: string | null = null,
) =>
  buildSceneFilterArgs({
    backgrounds: { pathFor: () => '/data/assets/1/scene.png' },
    narrationPath: null,
    sceneSeconds: [2, 10],
    scenes: [
      { index: 0, text: 'Uno', backgroundId: null },
      { index: 1, text: 'Dos', backgroundId },
    ],
    template,
    look,
    visualStyle: visualStyleOrNull(visualStyleId),
    videoPath: '/data/render/job/video.mp4',
  }).join(' ');

describe('buildSceneFilterArgs push-in', () => {
  it('emits one frame per input frame so scenes keep their length', () => {
    for (const backgroundId of [null, 7]) {
      const zooms =
        argsFor('plano', backgroundId).match(/zoompan=[^[;]*/g) ?? [];
      expect(zooms).toHaveLength(2);
      for (const zoom of zooms) {
        expect(zoom).toContain(':d=1:');
      }
    }
  });

  it('skips the push-in for the still look', () => {
    expect(argsFor('fijo', null)).not.toContain('zoompan=');
  });
});

describe('buildSceneFilterArgs visual style', () => {
  it('replaces the look colour but keeps its motion and lower third', () => {
    const mono = argsFor('mono', 7, 'thermal');
    expect(mono).not.toContain('hue=s=0');
    expect(mono).toContain('lutrgb=r=');
    expect(argsFor('fijo', 7, 'thermal')).not.toContain('zoompan=');
    const barra = argsFor('barra', 7, 'blueprint');
    expect(barra.indexOf('edgedetect')).toBeLessThan(barra.indexOf('drawbox='));
  });

  it('paints scenes without image with the style and burns no cue', () => {
    const args = argsFor('plano', null, 'blueprint');
    expect(args).toContain('color=c=0x0b3d91:');
    expect(args).not.toContain('subtitles=');
  });

  it('keeps the current render when there is no style', () => {
    const args = argsFor('calido', 7);
    expect(args).toContain('colorbalance=rs=0.06:bs=-0.04');
    expect(args).toContain(`color=c=${template.frame.background}:`);
    expect(args).not.toContain('FontName=');
  });
});

describe('buildSceneFilterArgs clips', () => {
  const clipArgs = () =>
    buildSceneFilterArgs({
      backgrounds: { pathFor: () => '/data/assets/1/toma.mp4' },
      narrationPath: null,
      sceneSeconds: [2, 10],
      scenes: [
        { index: 0, text: 'Uno', backgroundId: null },
        { index: 1, text: 'Dos', backgroundId: 7 },
      ],
      template,
      videoPath: '/data/render/job/video.mp4',
    });

  it('loops a library clip for the scene length and fills the frame', () => {
    const args = clipArgs();
    const input = args.indexOf('/data/assets/1/toma.mp4');
    expect(args.slice(input - 5, input + 1)).toEqual([
      '-stream_loop',
      '-1',
      '-t',
      '10.4',
      '-i',
      '/data/assets/1/toma.mp4',
    ]);
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain(
      '[1:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30',
    );
    expect(graph.match(/zoompan=/g)).toHaveLength(1);
  });

  it('never maps the clip sound', () => {
    expect(clipArgs().join(' ')).not.toContain('1:a');
  });
});

describe('buildSceneFilterArgs crossfades', () => {
  it('pads each scene by its crossfade so the video lasts the sum of the scenes', () => {
    const args = buildSceneFilterArgs({
      narrationPath: null,
      sceneSeconds: [2, 3, 3],
      scenes: [
        { index: 0, text: 'a', backgroundId: null },
        { index: 1, text: 'b', backgroundId: null },
        { index: 2, text: 'c', backgroundId: null },
      ],
      template: findRenderTemplate('vertical-reel')!,
      videoPath: '/data/render/job/video.mp4',
    });
    const graph = args[args.indexOf('-filter_complex') + 1];
    // Fades end on the boundaries 2 s and 5 s: the joined video lasts 8 s, not 7.2 s.
    expect(graph).toContain('xfade=transition=fade:duration=0.4:offset=1.600');
    expect(graph).toContain('xfade=transition=fade:duration=0.4:offset=4.600');
    const colors = args.filter(arg => arg.startsWith('color='));
    const lengths = colors.map(arg => /:d=([\d.]+):/.exec(arg)?.[1]);
    expect(lengths).toEqual(['2', '3.4', '3.4']);
  });
});
