import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './ApiError';
import { HttpClient } from './HttpClient';
import { installFetch, jsonResponse, pathOf } from './HttpClient.fixture';

describe('HttpClient — peticiones básicas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('construye la URL con la base y envía las cookies', async () => {
    const { calls } = installFetch(() => jsonResponse(200, { ok: true }));
    await expect(new HttpClient().get('/users/me')).resolves.toEqual({ ok: true });

    expect(pathOf(calls[0])).toBe('/users/me');
    expect(calls[0].init.credentials).toBe('include');
    expect(calls[0].init.method).toBe('GET');
  });

  it('serializa el cuerpo JSON y fija el Content-Type', async () => {
    const { calls } = installFetch(() => jsonResponse(200, {}));
    await new HttpClient().post('/users', { name: 'Ana' });

    expect(calls[0].init.body).toBe('{"name":"Ana"}');
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe(
      'application/json',
    );
  });

  it('no fija Content-Type en un upload multipart (lo pone el navegador)', async () => {
    const { calls } = installFetch(() => jsonResponse(200, {}));
    await new HttpClient().upload('/files', new FormData());

    expect(
      (calls[0].init.headers as Record<string, string>)['Content-Type'],
    ).toBeUndefined();
  });

  it('devuelve null ante un 204 y ante un cuerpo vacío', async () => {
    installFetch((_c, i) =>
      i === 0 ? jsonResponse(204, undefined) : jsonResponse(200, undefined),
    );
    const client = new HttpClient();
    await expect(client.delete('/users/1')).resolves.toBeNull();
    await expect(client.get('/nada')).resolves.toBeNull();
  });

  it('convierte un cuerpo no-JSON en un ApiError explícito', async () => {
    installFetch(() => ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => '<html>502 Bad Gateway</html>',
    }) as unknown as Response);

    await expect(new HttpClient().get('/x')).rejects.toMatchObject({
      error: 'Invalid Response',
    });
  });

  it('convierte un fallo de red en un ApiError con status 0', async () => {
    installFetch(() => {
      throw new TypeError('Failed to fetch');
    });

    await expect(new HttpClient().get('/x')).rejects.toMatchObject({
      statusCode: 0,
      error: 'Network Error',
    });
  });

  it('mapea el cuerpo de error del backend a un ApiError tipado', async () => {
    installFetch(() =>
      jsonResponse(409, {
        statusCode: 409,
        error: 'Conflict',
        message: 'Email duplicado',
        requestId: 'req_7',
      }),
    );

    await expect(new HttpClient().postPublic('/auth/register', {})).rejects.toMatchObject(
      { statusCode: 409, error: 'Conflict', requestId: 'req_7' },
    );
  });
});

describe('HttpClient — cancelación', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('un AbortError externo se propaga TAL CUAL, no como error de red', async () => {
    const controller = new AbortController();
    installFetch(async () => {
      controller.abort();
      throw new DOMException('The operation was aborted.', 'AbortError');
    });

    const error = await new HttpClient()
      .get('/users/me', { signal: controller.signal })
      .catch((e: unknown) => e);

    expect((error as Error).name).toBe('AbortError');
    expect(error).not.toBeInstanceOf(ApiError);
  });

  it('una señal ya abortada no se convierte en ApiError de red', async () => {
    const controller = new AbortController();
    controller.abort();
    installFetch(() => {
      throw new DOMException('The operation was aborted.', 'AbortError');
    });

    const error = await new HttpClient()
      .get('/x', { signal: controller.signal })
      .catch((e: unknown) => e);

    expect((error as Error).name).toBe('AbortError');
  });

  it('una cancelación NO dispara refresh de sesión', async () => {
    const controller = new AbortController();
    const { calls } = installFetch(() => {
      controller.abort();
      throw new DOMException('aborted', 'AbortError');
    });

    await new HttpClient().get('/users/me', { signal: controller.signal }).catch(() => {});
    expect(calls.filter(c => c.url.endsWith('/auth/refresh'))).toHaveLength(0);
  });

  it('el timeout interno sí se reporta como error de red con mensaje propio', async () => {
    vi.useFakeTimers();
    try {
      installFetch(
        (call) =>
          new Promise<Response>((_resolve, reject) => {
            (call.init.signal as AbortSignal).addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            );
          }),
      );

      const promise = new HttpClient().get('/lento').catch((e: unknown) => e);
      await vi.advanceTimersByTimeAsync(30_000);

      const error = await promise;
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).statusCode).toBe(0);
      expect((error as ApiError).message).toMatch(/Tiempo de espera agotado/);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('HttpClient — no deja timers ni listeners colgando', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('limpia el timeout de una petición correcta', async () => {
    installFetch(() => jsonResponse(200, {}));
    await new HttpClient().get('/ok');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('REGRESIÓN: también limpia el timeout cuando la petición RECHAZA', async () => {
    // La rama de error no hacía `clearTimeout` ni quitaba el listener: cada
    // petición fallida dejaba un timer de 30 s vivo.
    installFetch(() => {
      throw new TypeError('Failed to fetch');
    });

    await new HttpClient().get('/ko').catch(() => {});
    expect(vi.getTimerCount()).toBe(0);
  });

  it('limpia el timeout de una respuesta 4xx', async () => {
    installFetch(() => jsonResponse(404, { statusCode: 404 }));
    await new HttpClient().postPublic('/x').catch(() => {});
    expect(vi.getTimerCount()).toBe(0);
  });

  it('quita el listener `abort` de la señal externa al terminar', async () => {
    installFetch(() => jsonResponse(200, {}));
    const controller = new AbortController();
    const removeSpy = vi.spyOn(controller.signal, 'removeEventListener');

    await new HttpClient().get('/ok', { signal: controller.signal });

    expect(removeSpy).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un ciclo completo 401 → refresh → reintento no deja timers', async () => {
    const seen = new Map<string, number>();
    installFetch(call => {
      const path = pathOf(call);
      if (path === '/auth/refresh') return jsonResponse(200, {});
      const count = (seen.get(path) ?? 0) + 1;
      seen.set(path, count);
      return count === 1
        ? jsonResponse(401, { statusCode: 401, error: 'Unauthorized', message: 'x' })
        : jsonResponse(200, {});
    });

    await new HttpClient().get('/users/me');
    expect(vi.getTimerCount()).toBe(0);
  });
});
