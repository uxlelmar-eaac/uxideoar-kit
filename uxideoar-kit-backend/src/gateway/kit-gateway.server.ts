import http, {
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from 'node:http';
import net from 'node:net';
import { renderSplashHtml } from './splash.html';

export type AutoStartState =
  'idle' | 'starting' | 'ready' | 'error' | 'auth_required';

export interface KitGatewayOptions {
  /** Host donde escucha el gateway (predeterminado: 127.0.0.1). */
  readonly bindHost: string;
  /** Puerto único que abre el navegador (KIT_UI_PORT, predeterminado: 3080). */
  readonly publicPort: number;
  /** Puerto interno donde escucha el contenedor frontend del producto (3082). */
  readonly frontendInternalPort: number;
  /** Puerto local de la API de control del Kit (4080). */
  readonly apiPort: number;
  /** Token de sesión inyectado server-side en /api/kit/*. */
  readonly sessionToken: string;
}

export interface KitGatewayHandle {
  readonly server: Server;
  readonly publicUrl: string;
  setAutoStartState(state: AutoStartState, error?: string | null): void;
  close(): Promise<void>;
}

/**
 * Gateway HTTP unificado del Kit en `http://<bindHost>:<publicPort>`:
 *
 * - `/api/kit/*`          → Proxy a la API de control (:4080) inyectando
 *                           `X-Kit-Token` server-side (sin buffering para SSE).
 * - `/_kit-gateway/health`→ Estado del gateway y si la app interna responde.
 * - `/*`                  → Proxy transparente al contenedor de Uxideoar
 *                           (:3082). Si aún arranca o está detenido, sirve la
 *                           pantalla mínima de arranque/recuperación para
 *                           navegaciones HTML (cero ERR_CONNECTION_REFUSED).
 */
export const startKitGateway = async (
  options: KitGatewayOptions,
): Promise<KitGatewayHandle> => {
  let autoStartState: AutoStartState = 'idle';
  let autoStartError: string | null = null;
  const splashHtml = renderSplashHtml();

  const probeFrontendReady = async (): Promise<boolean> => {
    try {
      const response = await fetch(
        `http://127.0.0.1:${options.frontendInternalPort}/app`,
        {
          method: 'HEAD',
          signal: AbortSignal.timeout(1500),
          redirect: 'manual',
        },
      );
      return response.status >= 200 && response.status < 500;
    } catch {
      return false;
    }
  };

  const proxyHttp = (
    req: IncomingMessage,
    res: ServerResponse,
    targetPort: number,
    targetPath: string,
    extraHeaders: Record<string, string>,
    onConnectError: (err: Error) => void,
  ): void => {
    const headers: Record<string, string | string[] | undefined> = {
      ...req.headers,
      ...extraHeaders,
      host: `127.0.0.1:${targetPort}`,
    };
    // Nunca reenviar un x-kit-token que pudiera venir del navegador.
    if (!('x-kit-token' in extraHeaders)) {
      delete headers['x-kit-token'];
    }

    const upstream = http.request(
      {
        hostname: '127.0.0.1',
        port: targetPort,
        path: targetPath,
        method: req.method,
        headers,
      },
      upstreamRes => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );

    upstream.on('error', err => {
      if (res.headersSent) {
        res.end();
        return;
      }
      onConnectError(err);
    });

    res.on('close', () => {
      if (!res.writableEnded && !upstream.destroyed) upstream.destroy();
    });

    req.pipe(upstream);
  };

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';

    // 1. Salud del gateway (para la pantalla de arranque y verificación).
    if (
      rawUrl === '/_kit-gateway/health' ||
      rawUrl.startsWith('/_kit-gateway/health?')
    ) {
      void probeFrontendReady().then(stackReady => {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          JSON.stringify({
            gateway: 'ok',
            stackReady,
            autoStartState,
            autoStartError,
          }),
        );
      });
      return;
    }

    // 2. BFF de la API del Kit: /api/kit/* → 127.0.0.1:<apiPort>/* con X-Kit-Token.
    if (rawUrl === '/api/kit' || rawUrl.startsWith('/api/kit/')) {
      const stripped = rawUrl.slice('/api/kit'.length) || '/';
      proxyHttp(
        req,
        res,
        options.apiPort,
        stripped,
        { 'x-kit-token': options.sessionToken },
        () => {
          res.writeHead(503, {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(
            JSON.stringify({
              error: 'La API de control local del Kit no responde todavía.',
            }),
          );
        },
      );
      return;
    }

    // 3. Resto del tráfico → App principal de Uxideoar en Docker.
    const forwardedHost =
      req.headers.host ?? `${options.bindHost}:${options.publicPort}`;
    proxyHttp(
      req,
      res,
      options.frontendInternalPort,
      rawUrl,
      {
        'x-forwarded-host': forwardedHost,
        'x-forwarded-proto': 'http',
      },
      () => {
        const accept = req.headers.accept ?? '';
        const wantsHtml =
          req.method === 'GET' &&
          (accept.includes('text/html') || accept === '*/*' || accept === '');
        if (wantsHtml) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
          });
          res.end(splashHtml);
          return;
        }
        res.writeHead(503, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(
          JSON.stringify({
            error:
              'El motor local de Uxideoar se está iniciando o está detenido.',
          }),
        );
      },
    );
  });

  // Soporte transparente de WebSockets (HMR / eventos en tiempo real).
  server.on('upgrade', (req, socket, head) => {
    const upstream = net.connect(
      options.frontendInternalPort,
      '127.0.0.1',
      () => {
        const headerLines = Object.entries(req.headers)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
        upstream.write(
          `${req.method ?? 'GET'} ${req.url ?? '/'} HTTP/${req.httpVersion}\r\n` +
            `${headerLines.join('\r\n')}\r\n\r\n`,
        );
        if (head.length > 0) upstream.write(head);
        upstream.pipe(socket);
        socket.pipe(upstream);
      },
    );
    upstream.on('error', () => socket.destroy());
    socket.on('error', () => upstream.destroy());
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.publicPort, options.bindHost, () => {
      server.removeListener('error', reject);
      resolve();
    });
  });

  return {
    server,
    publicUrl: `http://${options.bindHost}:${options.publicPort}`,
    setAutoStartState(state: AutoStartState, error?: string | null) {
      autoStartState = state;
      autoStartError = error ?? null;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close(err => (err ? reject(err) : resolve()));
      }),
  };
};
