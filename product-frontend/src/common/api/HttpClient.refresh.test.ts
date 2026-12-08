import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './ApiError';
import { HttpClient } from './HttpClient';
import {
  deferred,
  installFetch,
  jsonResponse,
  pathOf,
  pathsOf,
  unauthorized,
} from './HttpClient.fixture';

describe('HttpClient — refresh de sesión ante 401', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('refresca y reintenta la petición una sola vez', async () => {
    const { calls } = installFetch(call => {
      if (call.url.endsWith('/auth/refresh')) return jsonResponse(200, {});
      return calls.filter(c => c.url.endsWith('/users/me')).length === 1
        ? unauthorized()
        : jsonResponse(200, { id: 1 });
    });

    await expect(new HttpClient().get('/users/me')).resolves.toEqual({ id: 1 });
    expect(pathsOf(calls)).toEqual(['/users/me', '/auth/refresh', '/users/me']);
  });

  it('REGRESIÓN: N peticiones concurrentes con 401 disparan UN ÚNICO refresh', async () => {
    // El backend ROTA el refresh token: dos POST /auth/refresh concurrentes se
    // invalidan mutuamente y tiran la sesión. Todos los llamantes deben
    // engancharse al mismo mutex.
    const refreshGate = deferred<void>();
    const seen = new Map<string, number>();

    const { calls } = installFetch(async call => {
      const path = pathOf(call);
      if (path === '/auth/refresh') {
        await refreshGate.promise;
        return jsonResponse(200, {});
      }
      const count = (seen.get(path) ?? 0) + 1;
      seen.set(path, count);
      return count === 1 ? unauthorized() : jsonResponse(200, { path });
    });

    const client = new HttpClient();
    const inflight = Promise.all([
      client.get('/users/me'),
      client.get('/root/stats'),
      client.get('/root/users'),
      client.get('/theme'),
      client.get('/audit/logs'),
    ]);

    // Deja que las 5 reciban su 401 y pidan refresco antes de liberarlo.
    await vi.waitFor(() =>
      expect(calls.filter(c => c.url.endsWith('/auth/refresh'))).toHaveLength(1),
    );
    refreshGate.resolve();
    await expect(inflight).resolves.toHaveLength(5);

    const refreshes = calls.filter(c => c.url.endsWith('/auth/refresh'));
    expect(refreshes).toHaveLength(1);
    // 5 originales + 1 refresh + 5 reintentos.
    expect(calls).toHaveLength(11);
  });

  it('un refresh posterior (ya liberado el mutex) sí vuelve a lanzarse', async () => {
    const seen = new Map<string, number>();
    const { calls } = installFetch(call => {
      const path = pathOf(call);
      if (path === '/auth/refresh') return jsonResponse(200, {});
      const count = (seen.get(path) ?? 0) + 1;
      seen.set(path, count);
      return count === 1 ? unauthorized() : jsonResponse(200, {});
    });

    const client = new HttpClient();
    await client.get('/a');
    await client.get('/b');

    expect(calls.filter(c => c.url.endsWith('/auth/refresh'))).toHaveLength(2);
  });

  it('el propio /auth/refresh no intenta refrescarse a sí mismo (sin bucle)', async () => {
    const { calls } = installFetch(() => unauthorized());

    await expect(new HttpClient().refreshSession()).resolves.toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('si el refresh falla, avisa al handler de sesión y propaga el 401 original', async () => {
    installFetch(call =>
      call.url.endsWith('/auth/refresh') ? unauthorized() : unauthorized(),
    );

    const client = new HttpClient();
    const onUnauthorized = vi.fn();
    client.setUnauthorizedHandler(onUnauthorized);

    await expect(client.get('/users/me')).rejects.toMatchObject({ statusCode: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('tras un refresh fallido no se reintenta durante el periodo de enfriamiento', async () => {
    const { calls } = installFetch(() => unauthorized());
    const client = new HttpClient();

    await expect(client.get('/a')).rejects.toBeInstanceOf(ApiError);
    const afterFirst = calls.filter(c => c.url.endsWith('/auth/refresh')).length;

    await expect(client.get('/b')).rejects.toBeInstanceOf(ApiError);
    expect(calls.filter(c => c.url.endsWith('/auth/refresh'))).toHaveLength(
      afterFirst,
    );
  });

  it('un 403 no dispara refresh (no es una sesión caducada)', async () => {
    const { calls } = installFetch(() =>
      jsonResponse(403, { statusCode: 403, error: 'Forbidden', message: 'no' }),
    );

    await expect(new HttpClient().get('/root/users')).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(calls.filter(c => c.url.endsWith('/auth/refresh'))).toHaveLength(0);
  });

  it('postPublic nunca refresca (login, registro, verificación)', async () => {
    const { calls } = installFetch(() => unauthorized());

    await expect(new HttpClient().postPublic('/auth/login', {})).rejects.toMatchObject(
      { statusCode: 401 },
    );
    expect(pathsOf(calls)).toEqual(['/auth/login']);
  });

  it('si el reintento vuelve a dar 401, avisa al handler y no reintenta más', async () => {
    const { calls } = installFetch(call =>
      call.url.endsWith('/auth/refresh') ? jsonResponse(200, {}) : unauthorized(),
    );

    const client = new HttpClient();
    const onUnauthorized = vi.fn();
    client.setUnauthorizedHandler(onUnauthorized);

    await expect(client.get('/users/me')).rejects.toMatchObject({ statusCode: 401 });
    expect(pathsOf(calls)).toEqual(['/users/me', '/auth/refresh', '/users/me']);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('setUnauthorizedHandler devuelve una función para desregistrarse', async () => {
    installFetch(() => unauthorized());
    const client = new HttpClient();
    const handler = vi.fn();
    const unregister = client.setUnauthorizedHandler(handler);
    unregister();

    await expect(client.get('/users/me')).rejects.toBeInstanceOf(ApiError);
    expect(handler).not.toHaveBeenCalled();
  });
});
