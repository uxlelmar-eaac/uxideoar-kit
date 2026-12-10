import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { startKitGateway, type KitGatewayHandle } from './kit-gateway.server';

const listenEphemeral = (
  handler: http.RequestListener,
): Promise<{ server: Server; port: number }> =>
  new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, port: addr.port });
    });
  });

const closeServer = (server: Server): Promise<void> =>
  new Promise(resolve => server.close(() => resolve()));

describe('startKitGateway', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      if (fn) await fn();
    }
  });

  it('inyecta X-Kit-Token en /api/kit/* y nunca reenvía token del navegador', async () => {
    let seenToken: string | undefined;
    let seenPath: string | undefined;

    const api = await listenEphemeral((req, res) => {
      seenToken = req.headers['x-kit-token'] as string | undefined;
      seenPath = req.url;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    cleanups.push(() => closeServer(api.server));

    const gw: KitGatewayHandle = await startKitGateway({
      bindHost: '127.0.0.1',
      publicPort: 0,
      frontendInternalPort: 1, // inalcanzable intencionalmente
      apiPort: api.port,
      sessionToken: 'secret-session-token',
    });
    cleanups.push(() => gw.close());
    const gwPort = (gw.server.address() as AddressInfo).port;

    const res = await fetch(`http://127.0.0.1:${gwPort}/api/kit/status?x=1`, {
      headers: { 'x-kit-token': 'forged-by-browser' },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(seenToken).toBe('secret-session-token');
    expect(seenPath).toBe('/status?x=1');
  });

  it('sirve pantalla de arranque HTML cuando la app interna aún no responde', async () => {
    const gw = await startKitGateway({
      bindHost: '127.0.0.1',
      publicPort: 0,
      frontendInternalPort: 1,
      apiPort: 1,
      sessionToken: 'tok',
    });
    cleanups.push(() => gw.close());
    const gwPort = (gw.server.address() as AddressInfo).port;

    const res = await fetch(`http://127.0.0.1:${gwPort}/app`, {
      headers: { Accept: 'text/html' },
    });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Iniciando Uxideoar');
    expect(html).toContain('Iniciar sesión y vincular');
    expect(html).toContain('/api/kit/cloud/pair/start');
    expect(html).toContain('/api/kit/cloud/pair/exchange');

    gw.setAutoStartState('auth_required', null);
    const healthRes = await fetch(
      `http://127.0.0.1:${gwPort}/_kit-gateway/health`,
    );
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      autoStartState: string;
      autoStartError: string | null;
    };
    expect(health.autoStartState).toBe('auth_required');
    expect(health.autoStartError).toBeNull();
  });

  it('reenvía tráfico normal a la app interna cuando está arriba', async () => {
    const app = await listenEphemeral((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(`app:${req.url}`);
    });
    cleanups.push(() => closeServer(app.server));

    const gw = await startKitGateway({
      bindHost: '127.0.0.1',
      publicPort: 0,
      frontendInternalPort: app.port,
      apiPort: 1,
      sessionToken: 'tok',
    });
    cleanups.push(() => gw.close());
    const gwPort = (gw.server.address() as AddressInfo).port;

    const res = await fetch(`http://127.0.0.1:${gwPort}/app/studio`);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('app:/app/studio');

    const health = await fetch(
      `http://127.0.0.1:${gwPort}/_kit-gateway/health`,
    );
    expect(health.status).toBe(200);
    const healthJson = (await health.json()) as { stackReady: boolean };
    expect(healthJson.stackReady).toBe(true);
  });
});
