import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PANELS,
  PANEL_MIDDLEWARE_MATCHERS,
} from './common/core/access/panelPermissions';
import { config, middleware } from './middleware';

const ORIGIN = 'https://app.ejemplo.com';
const NOW_SECONDS = Math.floor(Date.UTC(2026, 0, 1, 12, 0, 0) / 1000);

/** Firma irrelevante: el middleware decodifica el payload sin verificarla. */
function makeToken(payload: Record<string, unknown>): string {
  const b64 = (value: object) =>
    Buffer.from(JSON.stringify(value))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.firma-no-verificada`;
}

function makeRequest(pathname: string, token?: string): NextRequest {
  const request = new NextRequest(new URL(pathname, ORIGIN));
  if (token !== undefined) request.cookies.set('access_token', token);
  return request;
}

const validToken = (role: string, expOffset = 3600) =>
  makeToken({ sub: 1, role, exp: NOW_SECONDS + expOffset });

/** Destino de la respuesta: `null` si el middleware dejó pasar. */
function destinationOf(response: Response): string | null {
  const location = response.headers.get('location');
  return location ? new URL(location).pathname : null;
}

describe('middleware — alcance', () => {
  afterEach(() => vi.useRealTimers());

  it.each(['/', '/login', '/unauthorized', '/api/health'])(
    'deja pasar %s sin mirar la cookie (no es un panel)',
    pathname => {
      expect(destinationOf(middleware(makeRequest(pathname)))).toBeNull();
    },
  );
});

describe('middleware — sesión ausente', () => {
  it.each(PANELS.map(p => p.path))(
    '%s sin cookie redirige a /login',
    pathname => {
      expect(destinationOf(middleware(makeRequest(pathname)))).toBe('/login');
    },
  );

  it('una cookie vacía cuenta como ausencia de sesión', () => {
    expect(destinationOf(middleware(makeRequest('/app', '')))).toBe('/login');
  });

  it('no arrastra un `?redirect=` (superficie de open redirect)', () => {
    const request = new NextRequest(
      new URL('/app?next=https://evil.io', ORIGIN),
    );
    const location = middleware(request).headers.get('location');
    expect(new URL(location as string).search).toBe('');
  });
});

describe('middleware — token ilegible', () => {
  it.each([
    ['no es un JWT', 'basura'],
    ['sin payload', 'soloUnaParte'],
    ['payload no base64', 'a.@@@@.c'],
    ['payload no JSON', `a.${Buffer.from('no json').toString('base64url')}.c`],
    [
      'payload que no es objeto',
      `a.${Buffer.from('"cadena"').toString('base64url')}.c`,
    ],
    ['payload null', `a.${Buffer.from('null').toString('base64url')}.c`],
  ])('%s → /login sin lanzar', (_label, token) => {
    expect(destinationOf(middleware(makeRequest('/app', token)))).toBe('/login');
  });
});

describe('middleware — access caducado (sesión recuperable)', () => {
  afterEach(() => vi.useRealTimers());

  function freezeNow() {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_SECONDS * 1000);
  }

  it('un token vigente pasa', () => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest('/app', validToken('ADMIN')))),
    ).toBeNull();
  });

  it('REGRESIÓN: un token caducado con rol válido deja pasar (refresh en cliente)', () => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest('/app', validToken('ADMIN', -3600)))),
    ).toBeNull();
  });

  it('token caducado hace 30 s exactos con rol válido también deja pasar', () => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest('/app', validToken('ADMIN', -30)))),
    ).toBeNull();
  });

  it.each([
    ['sin exp', { sub: 1, role: 'ADMIN' }],
    ['exp como string', { sub: 1, role: 'ADMIN', exp: '99999999999' }],
    ['exp null', { sub: 1, role: 'ADMIN', exp: null }],
    ['exp NaN', { sub: 1, role: 'ADMIN', exp: Number.NaN }],
    ['exp Infinity', { sub: 1, role: 'ADMIN', exp: Number.POSITIVE_INFINITY }],
  ])('un %s con rol válido deja pasar (exp no bloquea el shell)', (_label, payload) => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest('/app', makeToken(payload)))),
    ).toBeNull();
  });
});

describe('middleware — autorización por rol', () => {
  afterEach(() => vi.useRealTimers());

  function freezeNow() {
    vi.useFakeTimers();
    vi.setSystemTime(NOW_SECONDS * 1000);
  }

  it('ROOT entra en todos los paneles', () => {
    freezeNow();
    for (const panel of PANELS) {
      expect(
        destinationOf(middleware(makeRequest(panel.path, validToken('ROOT')))),
      ).toBeNull();
    }
  });

  it.each([
    ['/root', 'ADMIN'],
    ['/manager', 'ADMIN'],
    ['/auditor', 'MANAGER'],
    ['/app', 'MANAGER'],
  ])('%s con rol %s redirige a /unauthorized', (pathname, role) => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest(pathname, validToken(role)))),
    ).toBe('/unauthorized');
  });

  it.each([
    'SUPERADMIN',
    'BILLING',
    'STAFF',
    '',
    '__proto__',
  ])(
    'FAIL-CLOSED: el rol desconocido %p no entra en /admin',
    role => {
      freezeNow();
      expect(
        destinationOf(middleware(makeRequest('/app', validToken(role)))),
      ).toBe('/unauthorized');
    },
  );

  it('un token sin `role` va a /unauthorized', () => {
    freezeNow();
    const token = makeToken({ sub: 1, exp: NOW_SECONDS + 3600 });
    expect(destinationOf(middleware(makeRequest('/app', token)))).toBe(
      '/unauthorized',
    );
  });

  it('protege también las subrutas del panel', () => {
    freezeNow();
    expect(
      destinationOf(middleware(makeRequest('/root/stats', validToken('ADMIN')))),
    ).toBe('/unauthorized');
    expect(
      destinationOf(middleware(makeRequest('/root/stats', validToken('ROOT')))),
    ).toBeNull();
  });
});

describe('config.matcher sincronizado con PANELS', () => {
  it('cubre exactamente los paneles declarados', () => {
    expect([...config.matcher].sort()).toEqual(
      [...PANEL_MIDDLEWARE_MATCHERS].sort(),
    );
  });

  it('hay un patrón por panel, sin duplicados', () => {
    expect(config.matcher).toHaveLength(PANELS.length);
    expect(new Set(config.matcher).size).toBe(PANELS.length);
  });

  it('cada patrón incluye las subrutas (`/:path*`)', () => {
    for (const pattern of config.matcher) {
      expect(pattern).toMatch(/^\/[a-z-]+\/:path\*$/);
    }
  });

  it('cada panel de PANELS tiene su patrón en el matcher', () => {
    for (const panel of PANELS) {
      expect(config.matcher).toContain(`${panel.path}/:path*`);
    }
  });
});
