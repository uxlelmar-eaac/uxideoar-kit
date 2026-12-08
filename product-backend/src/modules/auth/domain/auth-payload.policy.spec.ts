import { parseUserIdFromSub } from './auth-payload.policy';
import { toPublicSessionUser } from './session-user.mapper';
import type { User } from '../../users/domain/user.interface';

describe('parseUserIdFromSub', () => {
  it('acepta un `sub` numérico', () => {
    expect(parseUserIdFromSub(7)).toBe(7);
  });

  it('acepta un `sub` string (así viaja en muchos JWT)', () => {
    expect(parseUserIdFromSub('7')).toBe(7);
  });

  it('trunca decimales en lugar de redondear', () => {
    expect(parseUserIdFromSub(7.9)).toBe(7);
    expect(parseUserIdFromSub('7.9')).toBe(7);
  });

  it.each([0, -1, -100, '0', '-5'])(
    'rechaza el id no positivo %p (no existe usuario 0)',
    sub => {
      expect(parseUserIdFromSub(sub)).toBeNull();
    },
  );

  it.each(['', '   ', 'abc', 'null', '7abc', '1e', 'NaN'])(
    'rechaza el `sub` no numérico %p',
    sub => {
      expect(parseUserIdFromSub(sub)).toBeNull();
    },
  );

  it('rechaza Infinity y NaN sin lanzar', () => {
    expect(parseUserIdFromSub(Infinity)).toBeNull();
    expect(parseUserIdFromSub(-Infinity)).toBeNull();
    expect(parseUserIdFromSub(NaN)).toBeNull();
  });

  it('un `sub` manipulado a "1 OR 1=1" no produce un id', () => {
    expect(parseUserIdFromSub('1 OR 1=1')).toBeNull();
  });
});

describe('toPublicSessionUser', () => {
  const user: User = {
    id: 1,
    uuid: 'uuid-1',
    createdAt: new Date(0),
    updatedAt: new Date(1),
    isDeleted: false,
    deletionStage: 'NONE',
    deletedAt: null,
    deletedBy: null,
    deleteReason: null,
    purgeRequestedAt: null,
    purgeRequestedBy: null,
    email: 'a@b.c',
    username: 'anab',
    passwordHash: '$2b$12$hash-super-secreto',
    lastLoginAt: null,
    isEmailVerified: true,
    role: 'CLIENT',
    plan: 'free',
    failedLoginAttempts: 3,
    lockedUntil: null,
  };

  it('NUNCA propaga passwordHash a la sesión del cliente', () => {
    const session = toPublicSessionUser(user);
    expect(session).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(session)).not.toContain('$2b$');
  });

  it('no propaga los contadores de bloqueo ni el estado de borrado', () => {
    const session = toPublicSessionUser(user);
    for (const field of [
      'failedLoginAttempts',
      'lockedUntil',
      'isDeleted',
      'deletionStage',
      'deletedAt',
    ]) {
      expect(session).not.toHaveProperty(field);
    }
  });

  it('expone exactamente los 9 campos del contrato de sesión', () => {
    expect(Object.keys(toPublicSessionUser(user)).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'isEmailVerified',
      'name',
      'role',
      'updatedAt',
      'username',
      'uuid',
    ]);
  });

  it('copia los valores de identidad tal cual', () => {
    expect(toPublicSessionUser(user)).toMatchObject({
      id: 1,
      uuid: 'uuid-1',
      email: 'a@b.c',
      username: 'anab',
      role: 'CLIENT',
      isEmailVerified: true,
    });
  });

  it('tolera un usuario sin username (name y username quedan null)', () => {
    const session = toPublicSessionUser({ ...user, username: null });
    expect(session.username).toBeNull();
    expect(session.name).toBeNull();
  });
});
