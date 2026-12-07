import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './ApiError';
import { HttpClient } from './HttpClient';

const okResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('HttpClient', () => {
  it('hace GET a /api/kit/* y parsea el JSON', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(okResponse({ status: 'ok', version: '0.1.0' }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpClient();

    const result = await client.get<{ status: string }>('/health');

    expect(result.status).toBe('ok');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/kit/health',
      expect.objectContaining({ method: 'GET', cache: 'no-store' }),
    );
  });

  it('POST serializa el cuerpo como JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(okResponse({ timestamp: 't' }));
    vi.stubGlobal('fetch', fetchMock);
    const client = new HttpClient();

    await client.post('/stack/stop', { confirm: true });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/kit/stack/stop',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      }),
    );
  });

  it('lanza ApiError con el mensaje de la API cuando responde error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(okResponse({ error: 'Falta Docker.' }, 500)),
    );
    const client = new HttpClient();

    const error = await client
      .get('/status')
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe('Falta Docker.');
    expect((error as ApiError).status).toBe(500);
  });

  it('usa un mensaje genérico si el cuerpo no trae error legible', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })),
    );
    const client = new HttpClient();

    const error = await client
      .get('/status')
      .catch((caught: unknown) => caught);
    expect((error as ApiError).message).toContain('502');
  });
});
