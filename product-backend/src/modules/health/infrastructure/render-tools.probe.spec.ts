import { RenderToolsProbe } from './render-tools.probe';

describe('RenderToolsProbe', () => {
  it('reports each tool and caches the answer for a while', async () => {
    let clock = 0;
    const run = jest.fn((command: string) =>
      Promise.resolve(command !== 'ffprobe'),
    );
    const probe = new RenderToolsProbe(run, () => clock);

    await expect(probe.status()).resolves.toEqual({
      ffmpeg: true,
      ffprobe: false,
      edgeTts: true,
    });
    clock = 60_000;
    await probe.status();
    expect(run).toHaveBeenCalledTimes(3);

    clock = 6 * 60_000;
    await probe.status();
    expect(run).toHaveBeenCalledTimes(6);
  });

  it('checks the edge-tts binary the deployment configured', async () => {
    const previous = process.env.RENDER_TTS_BIN;
    process.env.RENDER_TTS_BIN = '/opt/edge-tts/bin/edge-tts';
    const run = jest.fn(() => Promise.resolve(true));

    await new RenderToolsProbe(run).status();

    expect(run).toHaveBeenCalledWith('/opt/edge-tts/bin/edge-tts', ['--help']);
    if (previous === undefined) delete process.env.RENDER_TTS_BIN;
    else process.env.RENDER_TTS_BIN = previous;
  });
});
