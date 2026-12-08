import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../../domain/user-role.type';
import { RolesGuard } from './roles.guard';

type Metadata = { [IS_PUBLIC_KEY]?: boolean; [ROLES_KEY]?: UserRole[] };

/**
 * Reflector real sustituido por un doble que devuelve la metadata declarada.
 * Así el test ejercita la lógica del guard sin montar un módulo de Nest.
 */
function makeReflector(metadata: Metadata): Reflector {
  return {
    getAllAndOverride: jest.fn((key: string) =>
      key === IS_PUBLIC_KEY ? metadata[IS_PUBLIC_KEY] : metadata[ROLES_KEY],
    ),
  } as unknown as Reflector;
}

function makeContext(user: unknown): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

const authPayload = (role: UserRole) => ({ sub: 1, email: 'a@b.c', role });

describe('RolesGuard', () => {
  it('deja pasar cuando el handler no declara @Roles (permisivo por defecto)', () => {
    const guard = new RolesGuard(makeReflector({}));
    expect(guard.canActivate(makeContext(undefined))).toBe(true);
  });

  it('deja pasar cuando @Roles se declara con una lista vacía', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: [] }));
    expect(guard.canActivate(makeContext(undefined))).toBe(true);
  });

  it('deja pasar una ruta @Public() sin mirar siquiera el rol', () => {
    const guard = new RolesGuard(
      makeReflector({ [IS_PUBLIC_KEY]: true, [ROLES_KEY]: ['ROOT'] }),
    );
    expect(guard.canActivate(makeContext(undefined))).toBe(true);
  });

  it('permite si el rol del usuario está en la lista requerida', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    expect(guard.canActivate(makeContext(authPayload('ROOT')))).toBe(true);
  });

  it('permite si el rol está entre varios permitidos', () => {
    const guard = new RolesGuard(
      makeReflector({ [ROLES_KEY]: ['ROOT', 'AUDITOR'] }),
    );
    expect(guard.canActivate(makeContext(authPayload('AUDITOR')))).toBe(true);
  });

  it('deniega si el rol del usuario NO está en la lista requerida', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    expect(guard.canActivate(makeContext(authPayload('CLIENT')))).toBe(false);
  });

  it('la comparación de rol es sensible a mayúsculas (no acepta "root")', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    expect(
      guard.canActivate(makeContext({ sub: 1, email: 'a@b.c', role: 'root' })),
    ).toBe(false);
  });

  it('lanza Forbidden si la ruta exige rol y no hay usuario en la request', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    expect(() => guard.canActivate(makeContext(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('lanza Forbidden si el usuario no tiene forma reconocible (sin rol)', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    expect(() => guard.canActivate(makeContext({ sub: 1 }))).toThrow(
      ForbiddenException,
    );
  });

  it('resuelve el rol desde un LoginResult (respuesta de LocalAuthGuard)', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    const loginResult = {
      accessToken: 'a',
      refreshToken: 'r',
      user: { id: 1, email: 'a@b.c', role: 'ROOT' },
    };
    expect(guard.canActivate(makeContext(loginResult))).toBe(true);
  });

  it('lanza Forbidden si el LoginResult viene sin rol embebido', () => {
    const guard = new RolesGuard(makeReflector({ [ROLES_KEY]: ['ROOT'] }));
    const loginResult = { accessToken: 'a', refreshToken: 'r', user: {} };
    expect(() => guard.canActivate(makeContext(loginResult))).toThrow(
      ForbiddenException,
    );
  });

  it('lee la metadata sobre [handler, class] para que @Roles del método gane', () => {
    const getAllAndOverride = jest.fn((key: string) =>
      key === ROLES_KEY ? ['ROOT'] : undefined,
    );
    const reflector = { getAllAndOverride } as unknown as Reflector;
    const guard = new RolesGuard(reflector);
    guard.canActivate(makeContext(authPayload('ROOT')));
    expect(getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
  });
});
