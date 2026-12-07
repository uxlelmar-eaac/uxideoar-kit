import { NextRequest, NextResponse } from 'next/server';

/**
 * BFF seguro del panel: reenvía `/api/kit/*` hacia la API local de control
 * (127.0.0.1:KIT_API_PORT) inyectando server-side la cabecera `X-Kit-Token`.
 * El navegador NUNCA recibe el token (no vive en localStorage ni en el bundle).
 * Soporta streaming passthrough para el SSE de `logs/stream`.
 */

export const dynamic = 'force-dynamic';

const apiPort = (): string => process.env.KIT_API_PORT ?? '4080';

/** Cabeceras que no deben copiarse del upstream al cliente (SSE/compression). */
const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'transfer-encoding',
  'upgrade',
  'content-encoding',
  'content-length',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
]);

interface RouteContext {
  readonly params: Promise<{ readonly path: readonly string[] }>;
}

const forward = async (
  request: NextRequest,
  context: RouteContext,
): Promise<Response> => {
  const { path } = await context.params;
  const target = `http://127.0.0.1:${apiPort()}/${path.join('/')}${request.nextUrl.search}`;

  const headers = new Headers();
  for (const [key, value] of request.headers.entries()) {
    if (key === 'host' || key === 'connection' || key === 'content-length')
      continue;
    headers.set(key, value);
  }
  const sessionToken = process.env.KIT_SESSION_TOKEN ?? '';
  if (sessionToken) {
    headers.set('x-kit-token', sessionToken);
  }

  const method = request.method.toUpperCase();
  const body =
    method === 'GET' || method === 'HEAD'
      ? undefined
      : await request.arrayBuffer();

  const upstream = await fetch(target, {
    method,
    headers,
    body: body && body.byteLength > 0 ? body : undefined,
    // El BFF corre en Node (no edge): sin caché y sin timeout global para SSE.
    cache: 'no-store',
    // @ts-expect-error - duplex es requerido por undici para cuerpos en streaming
    duplex: 'half',
  });

  const responseHeaders = new Headers();
  for (const [key, value] of upstream.headers.entries()) {
    if (!HOP_BY_HOP.has(key)) responseHeaders.set(key, value);
  }

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders,
  });
};

export {
  forward as GET,
  forward as POST,
  forward as PATCH,
  forward as DELETE,
  forward as PUT,
};
