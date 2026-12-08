import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY, isPublicPath } from '../decorators/public.decorator';
import { JwtAuthGuard } from './jwt-auth.guard';

function makeReflector(isPublic: boolean | undefined): {
  getAllAndOverride: jest.Mock;
} {
  return {
    getAllAndOverride: jest.fn(() => isPublic),
  };
}

function makeContext(options: {
  type?: string;
  url?: string;
  originalUrl?: string;
  user?: unknown;
}): ExecutionContext {
  const request = {
    url: options.url,
    originalUrl: options.originalUrl,
    user: options.user,
  };
  return {
    getType: () => options.type ?? 'http',
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  /**
   * `super.canActivate` es el guard de Passport: dispararlo requeriría una
   * estrategia registrada. Se espía para comprobar únicamente SI se delega.
   */
  function spyOnPassport(guard: JwtAuthGuard) {
    const parent = Object.getPrototypeOf(Object.getPrototypeOf(guard)) as {
      canActivate: (context: ExecutionContext) => unknown;
    };
    return jest.spyOn(parent, 'canActivate').mockReturnValue('PASSPORT');
  }

  afterEach(() => jest.restoreAllMocks());

  it('deja pasar sin autenticar un handler marcado con @Public()', () => {
    const guard = new JwtAuthGuard(makeReflector(true) as unknown as Reflector);
    const passport = spyOnPassport(guard);

    expect(guard.canActivate(makeContext({ url: '/users/me' }))).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });

  it('delega en Passport cuando la ruta NO es pública (deny by default)', () => {
    const guard = new JwtAuthGuard(
      makeReflector(undefined) as unknown as Reflector,
    );
    const passport = spyOnPassport(guard);

    expect(guard.canActivate(makeContext({ url: '/users/me' }))).toBe(
      'PASSPORT' as unknown as boolean,
    );
    expect(passport).toHaveBeenCalledTimes(1);
  });

  it('lee IS_PUBLIC_KEY sobre [handler, class]', () => {
    const reflector = makeReflector(true);
    const getAllAndOverride = reflector.getAllAndOverride;
    void new JwtAuthGuard(reflector as unknown as Reflector).canActivate(
      makeContext({ url: '/x' }),
    );
    expect(getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
  });

  it('deja pasar los prefijos públicos por path (/health) sin decorador', () => {
    const guard = new JwtAuthGuard(
      makeReflector(undefined) as unknown as Reflector,
    );
    const passport = spyOnPassport(guard);

    expect(guard.canActivate(makeContext({ originalUrl: '/health' }))).toBe(
      true,
    );
    expect(
      guard.canActivate(makeContext({ originalUrl: '/health/ready?full=1' })),
    ).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });

  it('no revalida si otro guard ya resolvió `request.user` en esta petición', () => {
    const guard = new JwtAuthGuard(
      makeReflector(undefined) as unknown as Reflector,
    );
    const passport = spyOnPassport(guard);

    expect(
      guard.canActivate(makeContext({ url: '/users/me', user: { sub: 1 } })),
    ).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });

  it('deja pasar contextos no HTTP (websockets, colas…)', () => {
    const guard = new JwtAuthGuard(
      makeReflector(undefined) as unknown as Reflector,
    );
    const passport = spyOnPassport(guard);

    expect(guard.canActivate(makeContext({ type: 'ws' }))).toBe(true);
    expect(passport).not.toHaveBeenCalled();
  });
});

describe('isPublicPath', () => {
  it.each(['/health', '/health/', '/health/ready', '/health?verbose=1'])(
    'reconoce %s como público',
    path => expect(isPublicPath(path)).toBe(true),
  );

  it.each([
    '/healthz',
    '/health-check',
    '/api/health',
    '/users/me',
    '/',
    '',
    undefined,
  ])('NO abre %s', path => expect(isPublicPath(path)).toBe(false));
});
