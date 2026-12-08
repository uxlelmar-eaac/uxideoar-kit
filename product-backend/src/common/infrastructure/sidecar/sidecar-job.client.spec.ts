import { SidecarJobClient, SidecarJobError, parseSidecarStatus, sidecarEndpointFromEnv } from './sidecar-job.client';

const endpoint = { baseUrl: 'http://motion:4100', token: 'secret' };
const json = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) }) as Response;

describe('SidecarJobClient', () => {
  it('submits with the bearer token, polls until done and downloads the clip', async () => {
    const statuses = [{ status: 'queued' }, { status: 'running' }, { status: 'done', seconds: 4.5, framesPerSecond: 30 }];
    const fetchImpl = jest.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/v1/jobs')) return json({ id: 'job-1' }, 202);
      if (url.endsWith('/result')) return { ok: true, status: 200, arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer } as Response;
      void init;
      return json(statuses.shift());
    });
    const sleep = jest.fn(async () => undefined);
    const client = new SidecarJobClient(fetchImpl as unknown as typeof fetch, sleep, () => 0, 10);

    const clip = await client.run(endpoint, 'cartoon', { seconds: 4.5 }, 60_000);

    expect(clip).toEqual({ bytes: Buffer.from([1, 2, 3]), seconds: 4.5, framesPerSecond: 30 });
    const [, submit] = fetchImpl.mock.calls[0];
    expect(JSON.parse(String(submit?.body))).toEqual({ seconds: 4.5, task: 'cartoon' });
    expect((submit?.headers as Record<string, string>).Authorization).toBe('Bearer secret');
    expect(sleep).toHaveBeenCalledTimes(2);
  });

  it('turns a failed job, a refusal and a timeout into SidecarJobError', async () => {
    const failed = new SidecarJobClient((async () => json({ status: 'failed', error: 'no font' })) as unknown as typeof fetch);
    await expect(failed.await(endpoint, 'job-1', 1000)).rejects.toThrow('no font');

    const refused = new SidecarJobClient((async () => json({ error: 'Unknown task.' }, 400)) as unknown as typeof fetch);
    await expect(refused.submit(endpoint, 'nope', {})).rejects.toThrow('The sidecar refused the job: Unknown task.');

    let now = 0;
    const slow = new SidecarJobClient(
      (async () => json({ status: 'running' })) as unknown as typeof fetch,
      async () => {
        now += 5000;
      },
      () => now,
    );
    await expect(slow.await(endpoint, 'job-1', 9000)).rejects.toBeInstanceOf(SidecarJobError);
  });

  it('reports an unreachable or unhealthy sidecar without throwing', async () => {
    const down = new SidecarJobClient((async () => {
      throw new Error('ECONNREFUSED');
    }) as unknown as typeof fetch);
    await expect(down.health(endpoint)).resolves.toEqual({ ok: false, tasks: [] });

    const up = new SidecarJobClient((async () => json({ ok: true, tasks: ['diagram', 3] })) as unknown as typeof fetch);
    await expect(up.health(endpoint)).resolves.toEqual({ ok: true, tasks: ['diagram'] });
  });
});

describe('sidecar helpers', () => {
  it('reads unknown statuses as pending', () => {
    expect(parseSidecarStatus({ status: 'queued' })).toEqual({ status: 'pending' });
    expect(parseSidecarStatus(null)).toEqual({ status: 'pending' });
  });

  it('turns an engine off when its URL is not set', () => {
    const previous = process.env.MOTION_RENDERER_URL;
    delete process.env.MOTION_RENDERER_URL;
    expect(sidecarEndpointFromEnv('MOTION_RENDERER_URL', 'MOTION_RENDERER_TOKEN')).toBeNull();
    process.env.MOTION_RENDERER_URL = 'http://motion:4100/';
    expect(sidecarEndpointFromEnv('MOTION_RENDERER_URL', 'MOTION_RENDERER_TOKEN')).toEqual({ baseUrl: 'http://motion:4100', token: '' });
    if (previous === undefined) delete process.env.MOTION_RENDERER_URL;
    else process.env.MOTION_RENDERER_URL = previous;
  });
});
