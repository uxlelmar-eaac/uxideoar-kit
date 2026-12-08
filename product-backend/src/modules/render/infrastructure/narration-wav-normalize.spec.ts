import {
  buildNarrationWavNormalizeArgs,
  isWavPath,
  normalizeNarrationToWav,
} from './narration-wav-normalize';

describe('narration-wav-normalize', () => {
  it('detects wav extensions case-insensitively', () => {
    expect(isWavPath('/a/narration.wav')).toBe(true);
    expect(isWavPath('/a/Narration.WAV')).toBe(true);
    expect(isWavPath('/a/voice.mp3')).toBe(false);
  });

  it('builds pcm wav ffmpeg args', () => {
    expect(buildNarrationWavNormalizeArgs('/in.mp3', '/out.wav')).toEqual([
      '-y',
      '-i',
      '/in.mp3',
      '-acodec',
      'pcm_s16le',
      '-ar',
      '44100',
      '-ac',
      '1',
      '/out.wav',
    ]);
  });

  it('runs ffmpeg when the source is not wav', async () => {
    const run = jest.fn(async () => undefined);
    await expect(
      normalizeNarrationToWav({
        inputPath: '/tmp/voice.mp3',
        outputPath: '/tmp/narration.wav',
        run,
      }),
    ).resolves.toBe('/tmp/narration.wav');
    expect(run).toHaveBeenCalledWith(
      'ffmpeg',
      expect.arrayContaining(['/tmp/voice.mp3', '/tmp/narration.wav']),
      expect.any(Object),
    );
  });

  it('skips ffmpeg when input is already the wav output', async () => {
    const run = jest.fn(async () => undefined);
    await expect(
      normalizeNarrationToWav({
        inputPath: '/tmp/narration.wav',
        outputPath: '/tmp/narration.wav',
        run,
      }),
    ).resolves.toBe('/tmp/narration.wav');
    expect(run).not.toHaveBeenCalled();
  });
});
