import { buildBedStemArgs, buildPreviewArgs, buildVoiceStemArgs } from './ffmpeg-audio-mix';

const graphOf = (args: readonly string[]): string => args[args.indexOf('-filter_complex') + 1];

describe('ffmpeg audio mix', () => {
  it('places each take at its block start and trims the voice to the track length', () => {
    const args = buildVoiceStemArgs({
      takes: [
        { path: 'a.mp3', startMs: 0 },
        { path: 'b.mp3', startMs: 1350 },
      ],
      voiceGain: 1.2,
      lengthMs: 4000,
      outputPath: 'voice.mp3',
    });
    const graph = graphOf(args);
    expect(args.filter((arg) => arg === '-i')).toHaveLength(2);
    expect(graph).toContain('[1:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=1350:all=1[t1]');
    expect(graph).toContain('[t0][t1]amix=inputs=2:normalize=0');
    expect(graph).toContain('volume=1.200,apad,atrim=0:4.000[out]');
    expect(args.at(-1)).toBe('voice.mp3');
  });

  it('does not amix a single take', () => {
    const graph = graphOf(buildVoiceStemArgs({ takes: [{ path: 'a.mp3', startMs: 0 }], voiceGain: 1, lengthMs: 1000, outputPath: 'v.mp3' }));
    expect(graph).toContain('[t0]anull[joined]');
  });

  it('loops and fades the music and places effects after it', () => {
    const args = buildBedStemArgs({
      musicPath: 'music.mp3',
      effects: [{ path: 'fx.mp3', startMs: 2000, gain: 0.5 }],
      musicGain: 0.25,
      sfxGain: 0.8,
      fadeInMs: 1000,
      fadeOutMs: 2000,
      lengthMs: 10_000,
      outputPath: 'bed.mp3',
    })!;
    const graph = graphOf(args);
    expect(args.slice(1, 5)).toEqual(['-stream_loop', '-1', '-i', 'music.mp3']);
    expect(graph).toContain('afade=t=in:st=0:d=1.000');
    expect(graph).toContain('afade=t=out:st=8.000:d=2.000[music]');
    expect(graph).toContain('[1:a]aformat=sample_rates=44100:channel_layouts=stereo,adelay=2000:all=1,volume=0.400[fx0]');
    expect(graph).toContain('[music][fx0]amix=inputs=2');
  });

  it('has no background without music or effects', () => {
    expect(
      buildBedStemArgs({
        musicPath: null,
        effects: [],
        musicGain: 1,
        sfxGain: 1,
        fadeInMs: 0,
        fadeOutMs: 0,
        lengthMs: 1000,
        outputPath: 'bed.mp3',
      }),
    ).toBeNull();
  });

  it('ducks the background under the voice in the preview when asked', () => {
    expect(graphOf(buildPreviewArgs({ voicePath: 'v', bedPath: 'b', ducking: true, outputPath: 'p' }))).toContain(
      'sidechaincompress',
    );
    expect(graphOf(buildPreviewArgs({ voicePath: 'v', bedPath: 'b', ducking: false, outputPath: 'p' }))).not.toContain(
      'sidechaincompress',
    );
  });
});
