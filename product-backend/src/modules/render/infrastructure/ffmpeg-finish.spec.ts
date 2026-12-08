import {
  assertClipRange,
  assertQuality,
  outputSize,
  parseBrand,
} from '../domain/render-finish';
import {
  buildConcatArgs,
  buildCoverArgs,
  buildTrimArgs,
  logoOverlayFilters,
  parseProbeOutput,
  shiftSrt,
  wrapCoverTitle,
} from './ffmpeg-finish';
import { buildSceneFilterArgs } from './ffmpeg-scene-filters';
import { RENDER_TEMPLATES } from '../domain/render-template';

const horizontal = RENDER_TEMPLATES.find(
  template => template.id === 'explainer-horizontal',
)!;
const vertical = RENDER_TEMPLATES.find(
  template => template.id === 'vertical-reel',
)!;

describe('render finish rules', () => {
  it('fills quality defaults and rejects unknown heights', () => {
    expect(assertQuality({})).toEqual({ height: null, fps: 30, crf: 23 });
    expect(() => assertQuality({ height: 999 })).toThrow('calidad');
  });

  it('keeps the short side at the quality height in every orientation', () => {
    expect(
      outputSize(horizontal.frame, assertQuality({ height: 1080 })),
    ).toEqual({ width: 1920, height: 1080 });
    expect(outputSize(vertical.frame, assertQuality({ height: 720 }))).toEqual({
      width: 720,
      height: 1280,
    });
    expect(outputSize(vertical.frame, null)).toEqual({
      width: 1080,
      height: 1920,
    });
  });

  it('requires cuts of at least three seconds', () => {
    expect(() => assertClipRange({ startMs: 1000, endMs: 2000 })).toThrow(
      'corte',
    );
    expect(assertClipRange({ startMs: 0, endMs: 15_000 })).toEqual({
      startMs: 0,
      endMs: 15_000,
    });
  });

  it('reads a malformed brand as not set', () => {
    expect(parseBrand({ logoPosition: 'centre' })).toBeNull();
    expect(parseBrand({ logoAssetId: 4 })?.logoPosition).toBe('top-right');
  });
});

describe('scene graph finishing', () => {
  const base = {
    narrationPath: null,
    sceneSeconds: [3],
    scenes: [{ index: 0, text: 'Hola', backgroundId: null }],
    template: horizontal,
    videoPath: '/job/video.mp4',
  };

  it('keeps the old graph and encoder when nothing is set', () => {
    const args = buildSceneFilterArgs(base);
    expect(args.join(' ')).toContain('[vout]');
    expect(args).not.toContain('-crf');
  });

  it('scales, sets the frame rate, the weight and lays the logo', () => {
    const args = buildSceneFilterArgs({
      ...base,
      quality: assertQuality({ height: 1080, fps: 60, crf: 18 }),
      logo: {
        path: '/assets/logo.png',
        brand: parseBrand({ logoAssetId: 3, logoPosition: 'bottom-left' })!,
      },
    });
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(graph).toContain('fps=60,scale=1920:1080');
    expect(graph).toContain('[1:v]scale=268:-1');
    expect(graph).toContain(
      '[vsub][logo]overlay=58:main_h-overlay_h-58:shortest=1[vout]',
    );
    expect(args).toEqual(
      expect.arrayContaining([
        '-loop',
        '1',
        '-i',
        '/assets/logo.png',
        '-crf',
        '18',
      ]),
    );
  });

  it('burns no subtitles in the scene graph: the final pass does', () => {
    const graph = buildSceneFilterArgs(base);
    expect(graph[graph.indexOf('-filter_complex') + 1]).toContain(
      '[vcat]null[vout]',
    );
    expect(graph.join(' ')).not.toContain('subtitles=');
  });
});

describe('finishing passes', () => {
  it('trims a cut with a fresh encode', () => {
    expect(
      buildTrimArgs({
        inputPath: 'in.mp4',
        outputPath: 'out.mp4',
        range: { startMs: 2500, endMs: 12_500 },
      }),
    ).toEqual(
      expect.arrayContaining(['-ss', '2.500', '-t', '10.000', 'out.mp4']),
    );
  });

  it('joins intro, video and outro, adding silence where there is none', () => {
    const args = buildConcatArgs({
      segments: [
        {
          path: 'intro.png',
          isImage: true,
          hasAudio: false,
          durationSeconds: 3,
        },
        {
          path: 'video.mp4',
          isImage: false,
          hasAudio: true,
          durationSeconds: 20,
        },
      ],
      width: 1280,
      height: 720,
      fps: 30,
      outputPath: 'out.mp4',
    });
    const graph = args[args.indexOf('-filter_complex') + 1];
    expect(args).toEqual(
      expect.arrayContaining([
        '-loop',
        '1',
        '-t',
        '3',
        '-i',
        'intro.png',
        'anullsrc=r=44100:cl=stereo',
      ]),
    );
    expect(graph).toContain('[2:a]aresample=44100');
    expect(graph).toContain('[1:a]aresample=44100');
    expect(graph).toContain('[cv0][ca0][cv1][ca1]concat=n=2:v=1:a=1[cv][ca]');
  });

  it('builds the cover from a frame or an image, with the title from a file', () => {
    const frame = buildCoverArgs({
      source: { kind: 'frame', videoPath: 'v.mp4', atSeconds: 4.2 },
      width: 1280,
      height: 720,
      outputPath: 'c.png',
    });
    expect(frame).toEqual([
      '-y',
      '-ss',
      '4.200',
      '-i',
      'v.mp4',
      '-frames:v',
      '1',
      'c.png',
    ]);
    const image = buildCoverArgs({
      source: { kind: 'image', imagePath: 'i.png' },
      width: 1280,
      height: 720,
      outputPath: 'c.png',
      title: { textFile: '/job/t.txt', fontFile: '/f.ttf' },
    });
    expect(image.join(' ')).toContain(
      "crop=1280:720,setsar=1,drawtext=fontfile='/f.ttf':textfile='/job/t.txt'",
    );
    expect(wrapCoverTitle('Cinco datos que no sabías del océano', 14)).toBe(
      'Cinco datos\nque no sabías\ndel océano',
    );
    const long =
      'Promo de 10 segundos de uxcupar.com: el juego de las sillas ahora es en línea';
    expect(wrapCoverTitle(long, 13)).toBe(
      'Promo de 10\nsegundos de\nuxcupar.com:\nel juego de…',
    );
  });

  it('places the logo in the asked corner', () => {
    const brand = parseBrand({
      logoAssetId: 1,
      logoPosition: 'top-right',
      logoScale: 0.1,
      logoOpacity: 0.5,
    })!;
    expect(
      logoOverlayFilters({
        input: '[a]',
        output: '[b]',
        logoIndex: 4,
        brand,
        width: 1000,
      }),
    ).toEqual([
      '[4:v]scale=100:-1,format=rgba,colorchannelmixer=aa=0.50[logo]',
      '[a][logo]overlay=main_w-overlay_w-30:30:shortest=1[b]',
    ]);
  });

  it('reads ffprobe json', () => {
    expect(
      parseProbeOutput(
        '{"streams":[{"codec_type":"video"},{"codec_type":"audio"}],"format":{"duration":"4.5"}}',
      ),
    ).toEqual({
      durationSeconds: 4.5,
      hasAudio: true,
    });
    expect(parseProbeOutput('nope')).toEqual({
      durationSeconds: 0,
      hasAudio: false,
    });
  });
});

describe('shiftSrt', () => {
  const srt =
    '1\n00:00:01,000 --> 00:00:03,000\nuno\n\n' +
    '2\n00:00:05,000 --> 00:00:08,000\ndos\n\n' +
    '3\n00:00:10,000 --> 00:00:12,000\ntres\n';

  it('keeps the cues inside a cut, relative to its start', () => {
    expect(shiftSrt(srt, { startMs: 4000, endMs: 11_000 }, 0)).toBe(
      '1\n00:00:01,000 --> 00:00:04,000\ndos\n\n2\n00:00:06,000 --> 00:00:07,000\ntres\n\n',
    );
  });

  it('moves every cue behind an intro', () => {
    expect(shiftSrt(srt, null, 3000)).toContain(
      '1\n00:00:04,000 --> 00:00:06,000\nuno',
    );
  });

  it('stays a valid file when nothing is left', () => {
    expect(shiftSrt(srt, { startMs: 20_000, endMs: 30_000 }, 0)).toContain(
      '00:00:00,000 --> 00:00:00,001',
    );
  });
});
