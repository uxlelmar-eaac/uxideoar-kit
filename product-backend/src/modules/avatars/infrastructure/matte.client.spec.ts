import { SidecarJobClient } from '../../../common/infrastructure/sidecar/sidecar-job.client';
import {
  MatteClient,
  MatteUnavailableError,
  unreachableMessage,
} from './matte.client';

const endpoint = { baseUrl: 'http://127.0.0.1:4410', token: '' };

describe('unreachableMessage', () => {
  it('names the URL and the network error so a dead engine is obvious', () => {
    const error = new TypeError('fetch failed', {
      cause: Object.assign(new Error('connect'), { code: 'ECONNREFUSED' }),
    });
    expect(unreachableMessage(endpoint, error)).toBe(
      'El motor de recorte de fondo no responde en http://127.0.0.1:4410 (ECONNREFUSED). Levántalo en Preparación y pulsa Regenerar.',
    );
  });

  it('tells a slow engine apart from a dead one', () => {
    const error = new DOMException('timed out', 'TimeoutError');
    expect(unreachableMessage(endpoint, error)).toMatch(/demasiado/);
  });
});

describe('MatteClient.assertReady', () => {
  const previous = process.env.MATTE_URL;
  afterEach(() => {
    if (previous === undefined) delete process.env.MATTE_URL;
    else process.env.MATTE_URL = previous;
  });

  it('throws when the engine health check fails', async () => {
    process.env.MATTE_URL = 'http://127.0.0.1:4410';
    const jobs = {
      health: jest.fn().mockResolvedValue({ ok: false, tasks: [] }),
    } as unknown as SidecarJobClient;
    const client = new MatteClient(fetch, jobs);
    await expect(client.assertReady()).rejects.toBeInstanceOf(
      MatteUnavailableError,
    );
  });

  it('passes when the engine answers', async () => {
    process.env.MATTE_URL = 'http://127.0.0.1:4410';
    const jobs = {
      health: jest.fn().mockResolvedValue({ ok: true, tasks: ['matte'] }),
    } as unknown as SidecarJobClient;
    await expect(new MatteClient(fetch, jobs).assertReady()).resolves.toBe(
      undefined,
    );
  });
});
