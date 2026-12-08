import { SidecarsProbe } from './sidecars.probe';

describe('SidecarsProbe', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('reports off without a URL, up with its tasks, down when it does not answer', async () => {
    delete process.env.MANIM_RENDERER_URL;
    delete process.env.VOICE_CLONE_URL;
    delete process.env.MATTE_URL;
    process.env.MOTION_RENDERER_URL = 'http://motion:4100/';
    process.env.GPU_WORKER_URL = 'http://gpu:4300';
    const check = jest.fn((endpoint: { baseUrl: string }) =>
      Promise.resolve(
        endpoint.baseUrl.includes('motion') ? { ok: true, tasks: ['cartoon'] } : { ok: false, tasks: ['ignored'] },
      ),
    );
    const status = await new SidecarsProbe(check).status();
    expect(status).toEqual({
      motion: { state: 'up', tasks: ['cartoon'] },
      manim: { state: 'off', tasks: [] },
      gpu: { state: 'down', tasks: [] },
      voiceClone: { state: 'off', tasks: [] },
      matte: { state: 'off', tasks: [] },
    });
    expect(check).toHaveBeenCalledWith({ baseUrl: 'http://motion:4100', token: '' });
  });

  it('checks the matte sidecar through its own MATTE_URL / MATTE_TOKEN pair', async () => {
    process.env.MATTE_URL = 'http://matte:4410';
    process.env.MATTE_TOKEN = 'matte-token';
    const check = jest.fn(() => Promise.resolve({ ok: true, tasks: ['avatar-matte'] as string[] }));
    const status = await new SidecarsProbe(check).status();
    expect(status.matte).toEqual({ state: 'up', tasks: ['avatar-matte'] });
    expect(check).toHaveBeenCalledWith({ baseUrl: 'http://matte:4410', token: 'matte-token' });
  });

  it('caches the answer for a short while', async () => {
    process.env.MOTION_RENDERER_URL = 'http://motion:4100';
    let clock = 0;
    const check = jest.fn(() => Promise.resolve({ ok: true, tasks: [] as string[] }));
    const probe = new SidecarsProbe(check, () => clock);
    await probe.status();
    clock = 10_000;
    await probe.status();
    expect(check).toHaveBeenCalledTimes(1);
    clock = 40_000;
    await probe.status();
    expect(check).toHaveBeenCalledTimes(2);
  });
});
