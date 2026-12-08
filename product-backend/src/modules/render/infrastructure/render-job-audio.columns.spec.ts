import { audioColumnsOf, audioSourceOf } from './render-job-audio.columns';
import { buildSceneFilterArgs } from './ffmpeg-scene-filters';
import { fallbackRenderTemplate } from '../domain/render-template';

describe('render job audio columns', () => {
  it('stores the workshop fields and reads them back', () => {
    const captions = [{ text: 'Hola', startMs: 0, endMs: 300 }];
    const columns = audioColumnsOf({
      audioTrackId: 't1',
      musicVolume: 1,
      ducking: false,
      captions,
    });
    expect(columns).toEqual({
      audioTrackId: 't1',
      musicVolume: 1,
      ducking: false,
      captions,
    });
    expect(audioSourceOf({ ...columns, captions: captions })).toEqual({
      audioTrackId: 't1',
      musicVolume: 1,
      ducking: false,
      captions,
    });
  });

  it('keeps older jobs exactly as they were', () => {
    expect(audioColumnsOf({})).toEqual({
      audioTrackId: null,
      musicVolume: null,
      ducking: null,
      captions: undefined,
    });
    expect(
      audioSourceOf({
        audioTrackId: null,
        musicVolume: null,
        ducking: null,
        captions: null,
      }),
    ).toEqual({});
  });

  it('drops malformed caption entries', () => {
    const read = audioSourceOf({
      audioTrackId: null,
      musicVolume: null,
      ducking: null,
      captions: [
        { text: 'ok', startMs: 0, endMs: 1 },
        { text: 3 },
        null,
      ] as never,
    });
    expect(read.captions).toEqual([{ text: 'ok', startMs: 0, endMs: 1 }]);
  });
});

describe('scene filters with a workshop track', () => {
  const base = {
    musicPath: 'bed.mp3',
    narrationPath: 'voice.wav',
    sceneSeconds: [2],
    scenes: [{ index: 0, text: 'Hola', backgroundId: null }],
    template: fallbackRenderTemplate(),
    videoPath: 'out.mp4',
  };
  const graphOf = (args: string[]) => args[args.indexOf('-filter_complex') + 1];

  it('plays the background at the track level and skips ducking when the mix says so', () => {
    const graph = graphOf(
      buildSceneFilterArgs({ ...base, musicVolume: 1, ducking: false }),
    );
    expect(graph).toContain('volume=1[mus]');
    expect(graph).not.toContain('sidechaincompress');
  });

  it('keeps the default level and ducking otherwise', () => {
    const graph = graphOf(buildSceneFilterArgs(base));
    expect(graph).toContain('volume=0.22[mus]');
    expect(graph).toContain('sidechaincompress');
  });
});
