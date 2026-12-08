import type { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  DEFAULT_USERS_PAGE_SIZE,
  MAX_USERS_PAGE_SIZE,
  UsersRepository,
  credentialsUserSelect,
  mutationUserSelect,
  normalizePagination,
  publicUserSelect,
} from './users.repository';

/**
 * REGRESIÓN DE SEGURIDAD.
 *
 * El backend llegó a serializar el usuario completo (incluido `passwordHash`)
 * en respuestas HTTP. Estas pruebas fijan el contrato: toda lectura que pueda
 * acabar en una respuesta usa una proyección `select` explícita y ninguna de
 * esas proyecciones contiene material sensible.
 *
 * No requieren base de datos: el cliente de Prisma se sustituye por un doble y
 * se inspeccionan los argumentos con los que se le llama.
 */

/** Campos que jamás pueden salir del backend por una ruta pública. */
const FORBIDDEN_IN_PUBLIC_RESPONSES = [
  'passwordHash',
  'emailToken',
  'failedLoginAttempts',
  'lockedUntil',
] as const;

type QueryArgs = { select?: Record<string, unknown>; [k: string]: unknown };

function makeRepository() {
  const userModel = {
    create: jest.fn().mockResolvedValue({}),
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    update: jest.fn().mockResolvedValue({}),
  };
  const prisma = {
    x: { user: userModel },
    emailVerificationCode: {},
    refreshToken: {},
  } as unknown as PrismaService;

  return { repository: new UsersRepository(prisma), userModel };
}

/** Argumentos de la última llamada al modelo `user`. */
function lastArgs(mock: jest.Mock): QueryArgs {
  const calls = mock.mock.calls as unknown[][];
  return calls.at(-1)?.[0] as QueryArgs;
}

describe('proyecciones de usuario', () => {
  it('publicUserSelect no expone NINGÚN campo sensible', () => {
    for (const field of FORBIDDEN_IN_PUBLIC_RESPONSES) {
      expect(publicUserSelect).not.toHaveProperty(field);
    }
  });

  it('publicUserSelect expone solo campos de perfil, y todos con `true`', () => {
    expect(Object.keys(publicUserSelect).sort()).toEqual(
      [
        'createdAt',
        'email',
        'id',
        'isEmailVerified',
        'lastLoginAt',
        'name',
        'plan',
        'role',
        'updatedAt',
        'username',
        'uuid',
      ].sort(),
    );
    expect(Object.values(publicUserSelect).every(v => v === true)).toBe(true);
  });

  it('mutationUserSelect es un superset de la pública, sin material sensible', () => {
    for (const key of Object.keys(publicUserSelect)) {
      expect(mutationUserSelect).toHaveProperty(key, true);
    }
    for (const field of FORBIDDEN_IN_PUBLIC_RESPONSES) {
      expect(mutationUserSelect).not.toHaveProperty(field);
    }
  });

  it('mutationUserSelect solo añade metadatos del ciclo de borrado', () => {
    const extra = Object.keys(mutationUserSelect).filter(
      k => !(k in publicUserSelect),
    );
    expect(extra.sort()).toEqual(
      [
        'deleteReason',
        'deletedAt',
        'deletedBy',
        'deletionStage',
        'isDeleted',
        'purgeRequestedAt',
      ].sort(),
    );
  });

  it('credentialsUserSelect es la ÚNICA proyección con passwordHash', () => {
    expect(credentialsUserSelect).toHaveProperty('passwordHash', true);
    expect(credentialsUserSelect).toHaveProperty('failedLoginAttempts', true);
    expect(credentialsUserSelect).toHaveProperty('lockedUntil', true);
    expect(publicUserSelect).not.toHaveProperty('passwordHash');
    expect(mutationUserSelect).not.toHaveProperty('passwordHash');
  });

  it('ninguna proyección incluye la relación de códigos de verificación', () => {
    for (const projection of [
      publicUserSelect,
      mutationUserSelect,
      credentialsUserSelect,
    ]) {
      expect(projection).not.toHaveProperty('emailVerifications');
      expect(projection).not.toHaveProperty('refreshTokens');
    }
  });
});

describe('UsersRepository — toda lectura pública proyecta con `select`', () => {
  it('getAllUsers usa publicUserSelect (nunca devuelve el hash)', async () => {
    const { repository, userModel } = makeRepository();
    await repository.getAllUsers();

    expect(lastArgs(userModel.findMany).select).toBe(publicUserSelect);
    expect(lastArgs(userModel.findMany).select).not.toHaveProperty(
      'passwordHash',
    );
  });

  it('findByEmail usa publicUserSelect', async () => {
    const { repository, userModel } = makeRepository();
    await repository.findByEmail('a@b.c');
    expect(lastArgs(userModel.findFirst).select).toBe(publicUserSelect);
  });

  it('findById usa publicUserSelect', async () => {
    const { repository, userModel } = makeRepository();
    await repository.findById(1);
    expect(lastArgs(userModel.findFirst).select).toBe(publicUserSelect);
  });

  it('searchUsers usa publicUserSelect', async () => {
    const { repository, userModel } = makeRepository();
    await repository.searchUsers('ana');
    expect(lastArgs(userModel.findMany).select).toBe(publicUserSelect);
  });

  it('createUser y updateUser proyectan con mutationUserSelect', async () => {
    const { repository, userModel } = makeRepository();
    await repository.createUser({
      email: 'a@b.c',
      name: 'A',
      passwordHash: 'x',
    } as never);
    expect(lastArgs(userModel.create).select).toBe(mutationUserSelect);

    await repository.updateUser(1, { name: 'B' });
    expect(lastArgs(userModel.update).select).toBe(mutationUserSelect);
  });

  it('deleteUser y reactivateUser proyectan con mutationUserSelect', async () => {
    const { repository, userModel } = makeRepository();
    await repository.deleteUser(1);
    expect(lastArgs(userModel.update).select).toBe(mutationUserSelect);

    await repository.reactivateUser(1);
    expect(lastArgs(userModel.update).select).toBe(mutationUserSelect);
  });

  it('updatePassword solo devuelve el id (no relee el hash recién escrito)', async () => {
    const { repository, userModel } = makeRepository();
    await repository.updatePassword(1, '$2b$12$hash');
    expect(lastArgs(userModel.update).select).toEqual({ id: true });
  });

  it('findAuthContextById proyecta el mínimo de autorización, sin hash', async () => {
    const { repository, userModel } = makeRepository();
    await repository.findAuthContextById(1);
    const select = lastArgs(userModel.findFirst).select;
    expect(select).toEqual({
      id: true,
      email: true,
      role: true,
      lockedUntil: true,
    });
    expect(select).not.toHaveProperty('passwordHash');
  });

  it('existsByEmailIncludingDeleted solo pide el id', async () => {
    const { repository, userModel } = makeRepository();
    await repository.existsByEmailIncludingDeleted('a@b.c');
    expect(lastArgs(userModel.findFirst).select).toEqual({ id: true });
  });

  it('isEmailVerified solo pide el flag', async () => {
    const { repository, userModel } = makeRepository();
    await repository.isEmailVerified('a@b.c');
    expect(lastArgs(userModel.findFirst).select).toEqual({
      isEmailVerified: true,
    });
  });

  it('las únicas lecturas con credenciales son las dos declaradas para login/cambio de contraseña', async () => {
    const { repository, userModel } = makeRepository();
    await repository.findByEmailForCredentials('a@b.c');
    expect(lastArgs(userModel.findFirst).select).toBe(credentialsUserSelect);

    await repository.findByIdForCredentials(1);
    expect(lastArgs(userModel.findFirst).select).toBe(credentialsUserSelect);
  });

  it('findById/findByIdForCredentials cortocircuitan con id inválido (sin ir a BD)', async () => {
    const { repository, userModel } = makeRepository();
    await expect(repository.findById(0)).resolves.toBeNull();
    await expect(repository.findById(NaN)).resolves.toBeNull();
    await expect(repository.findByIdForCredentials(NaN)).resolves.toBeNull();
    expect(userModel.findFirst).not.toHaveBeenCalled();
  });
});

describe('normalizePagination — ningún caller puede pedir la tabla entera', () => {
  it('aplica el tamaño de página por defecto', () => {
    expect(normalizePagination()).toEqual({
      skip: 0,
      take: DEFAULT_USERS_PAGE_SIZE,
    });
    expect(normalizePagination({})).toEqual({
      skip: 0,
      take: DEFAULT_USERS_PAGE_SIZE,
    });
  });

  it('recorta al máximo duro cualquier `take` excesivo', () => {
    expect(normalizePagination({ take: 10_000 }).take).toBe(
      MAX_USERS_PAGE_SIZE,
    );
    expect(normalizePagination({ take: Infinity }).take).toBe(
      DEFAULT_USERS_PAGE_SIZE,
    );
  });

  it.each([0, -1, -100, NaN])(
    'un take de %p cae al valor por defecto, nunca a "sin límite"',
    take => {
      expect(normalizePagination({ take }).take).toBe(DEFAULT_USERS_PAGE_SIZE);
    },
  );

  it('normaliza skip negativo o no numérico a 0', () => {
    expect(normalizePagination({ skip: -5 }).skip).toBe(0);
    expect(normalizePagination({ skip: NaN }).skip).toBe(0);
    expect(normalizePagination({ skip: Infinity }).skip).toBe(0);
  });

  it('trunca los decimales (Prisma exige enteros)', () => {
    expect(normalizePagination({ skip: 10.9, take: 5.9 })).toEqual({
      skip: 10,
      take: 5,
    });
  });

  it('acepta strings numéricos de la query string', () => {
    expect(
      normalizePagination({
        skip: '20' as unknown as number,
        take: '50' as unknown as number,
      }),
    ).toEqual({ skip: 20, take: 50 });
  });

  it('el máximo aplicado por getAllUsers es el mismo límite duro', async () => {
    const { repository, userModel } = makeRepository();
    await repository.getAllUsers({ take: 99_999 });
    expect(lastArgs(userModel.findMany).take).toBe(MAX_USERS_PAGE_SIZE);
  });
});
