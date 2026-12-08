import { MAX_VERIFICATION_ATTEMPTS } from '../../domain/email-verification.policy';
import type { UsersRepository } from '../../infrastructure/users.repository';
import { ConfirmEmailVerificationUseCase } from './confirm-email-verification.use-case';

/**
 * El repositorio se sustituye por un doble: este caso de uso es reglas de
 * negocio (caducidad + límite de intentos + un solo uso) y debe poder testearse
 * sin base de datos ni cliente de Prisma generado.
 */
type RepoDouble = {
  findByEmailWithDeletion: jest.Mock;
  findLatestActiveVerificationCode: jest.Mock;
  incrementVerificationAttempts: jest.Mock;
  markEmailVerificationCodeAsUsed: jest.Mock;
  updateUser: jest.Mock;
};

function makeRepo(overrides: Partial<RepoDouble> = {}): RepoDouble {
  return {
    findByEmailWithDeletion: jest.fn(),
    findLatestActiveVerificationCode: jest.fn(),
    incrementVerificationAttempts: jest.fn().mockResolvedValue(undefined),
    markEmailVerificationCodeAsUsed: jest.fn().mockResolvedValue(undefined),
    updateUser: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

function makeUseCase(repo: RepoDouble) {
  return new ConfirmEmailVerificationUseCase(
    repo as unknown as UsersRepository,
  );
}

const ACTIVE_USER = { id: 7, isDeleted: false };
const CODE = { id: 99, code: '123456', attempts: 0 };

describe('ConfirmEmailVerificationUseCase', () => {
  it('confirma el email cuando el código coincide y marca el código como usado', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue(CODE),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '123456'),
    ).resolves.toBe(true);

    expect(repo.markEmailVerificationCodeAsUsed).toHaveBeenCalledWith(99);
    expect(repo.updateUser).toHaveBeenCalledWith(7, { isEmailVerified: true });
    expect(repo.incrementVerificationAttempts).not.toHaveBeenCalled();
  });

  it('normaliza el email antes de buscar (mayúsculas y espacios)', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue(CODE),
    });

    await makeUseCase(repo).execute('  User@Example.COM ', '123456');

    expect(repo.findByEmailWithDeletion).toHaveBeenCalledWith(
      'user@example.com',
    );
  });

  it('el código es de un solo uso: se marca como usado y ya no puede reutilizarse', async () => {
    // Tras el primer uso, `findLatestActiveVerificationCode` (que filtra
    // `used: false`) deja de devolverlo.
    const findLatest = jest
      .fn()
      .mockResolvedValueOnce(CODE)
      .mockResolvedValueOnce(null);
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: findLatest,
    });
    const useCase = makeUseCase(repo);

    await expect(useCase.execute('user@example.com', '123456')).resolves.toBe(
      true,
    );
    await expect(useCase.execute('user@example.com', '123456')).resolves.toBe(
      false,
    );
    expect(repo.markEmailVerificationCodeAsUsed).toHaveBeenCalledTimes(1);
    expect(repo.updateUser).toHaveBeenCalledTimes(1);
  });

  it('un código caducado no existe para el repositorio ⇒ rechaza', async () => {
    // `findLatestActiveVerificationCode` filtra por `expiresAt > now`.
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue(null),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '123456'),
    ).resolves.toBe(false);
    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it('un código incorrecto incrementa los intentos y no verifica', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue(CODE),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '000000'),
    ).resolves.toBe(false);

    expect(repo.incrementVerificationAttempts).toHaveBeenCalledWith(99);
    expect(repo.markEmailVerificationCodeAsUsed).not.toHaveBeenCalled();
    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it('agotados los intentos, ni siquiera el código correcto sirve', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest
        .fn()
        .mockResolvedValue({ ...CODE, attempts: MAX_VERIFICATION_ATTEMPTS }),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '123456'),
    ).resolves.toBe(false);
    expect(repo.updateUser).not.toHaveBeenCalled();
    expect(repo.incrementVerificationAttempts).not.toHaveBeenCalled();
  });

  it('en el intento número MAX-1 todavía se acepta el código correcto', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue({
        ...CODE,
        attempts: MAX_VERIFICATION_ATTEMPTS - 1,
      }),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '123456'),
    ).resolves.toBe(true);
  });

  it('rechaza si el usuario no existe, sin tocar la tabla de códigos', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(null),
    });

    await expect(
      makeUseCase(repo).execute('nadie@example.com', '123456'),
    ).resolves.toBe(false);
    expect(repo.findLatestActiveVerificationCode).not.toHaveBeenCalled();
  });

  it('rechaza si la cuenta está borrada lógicamente', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest
        .fn()
        .mockResolvedValue({ id: 7, isDeleted: true }),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', '123456'),
    ).resolves.toBe(false);
    expect(repo.findLatestActiveVerificationCode).not.toHaveBeenCalled();
  });

  it('la comparación del código es exacta (no acepta espacios ni prefijos)', async () => {
    const repo = makeRepo({
      findByEmailWithDeletion: jest.fn().mockResolvedValue(ACTIVE_USER),
      findLatestActiveVerificationCode: jest.fn().mockResolvedValue(CODE),
    });

    await expect(
      makeUseCase(repo).execute('user@example.com', ' 123456'),
    ).resolves.toBe(false);
    await expect(
      makeUseCase(repo).execute('user@example.com', '12345'),
    ).resolves.toBe(false);
  });
});
