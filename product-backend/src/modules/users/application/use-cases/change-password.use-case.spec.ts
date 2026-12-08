import { BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  BCRYPT_ROUNDS,
  DECOY_PASSWORD_HASH,
} from '../../../../common/domain/password-policy';
import type { UsersRepository } from '../../infrastructure/users.repository';
import { ChangePasswordUseCase } from './change-password.use-case';

/**
 * bcrypt se dobla: con coste 12 cada hash real tarda cientos de ms y el objeto
 * bajo prueba es la MÁQUINA DE DECISIONES (orden de comprobaciones, bloqueo,
 * revocación de sesiones), no la primitiva criptográfica.
 */
jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

const compare = bcrypt.compare as unknown as jest.Mock;
const hash = bcrypt.hash as unknown as jest.Mock;

type RepoDouble = {
  findByIdForCredentials: jest.Mock;
  registerFailedLogin: jest.Mock;
  updatePassword: jest.Mock;
  resetLoginLock: jest.Mock;
  revokeAllRefreshTokens: jest.Mock;
};

function makeRepo(user: unknown): RepoDouble {
  return {
    findByIdForCredentials: jest.fn().mockResolvedValue(user),
    registerFailedLogin: jest.fn().mockResolvedValue(undefined),
    updatePassword: jest.fn().mockResolvedValue(undefined),
    resetLoginLock: jest.fn().mockResolvedValue(undefined),
    revokeAllRefreshTokens: jest.fn().mockResolvedValue(undefined),
  };
}

const useCaseFor = (repo: RepoDouble) =>
  new ChangePasswordUseCase(repo as unknown as UsersRepository);

const ACTIVE_USER = {
  id: 1,
  passwordHash: '$2b$12$hash-actual',
  lockedUntil: null,
};

const VALID_DTO = {
  currentPassword: 'Actual-Password1!',
  newPassword: 'Nueva-Password1!',
  confirmNewPassword: 'Nueva-Password1!',
};

describe('ChangePasswordUseCase', () => {
  beforeEach(() => {
    compare.mockReset().mockResolvedValue(true);
    hash.mockReset().mockResolvedValue('$2b$12$hash-nuevo');
  });

  describe('camino feliz', () => {
    it('hashea con el coste de la política y guarda la nueva contraseña', async () => {
      const repo = makeRepo(ACTIVE_USER);
      await expect(useCaseFor(repo).execute(1, VALID_DTO)).resolves.toEqual({
        id: 1,
        passwordChanged: true,
      });

      expect(hash).toHaveBeenCalledWith(VALID_DTO.newPassword, BCRYPT_ROUNDS);
      expect(repo.updatePassword).toHaveBeenCalledWith(1, '$2b$12$hash-nuevo');
    });

    it('limpia el bloqueo y REVOCA todas las sesiones abiertas', async () => {
      const repo = makeRepo(ACTIVE_USER);
      await useCaseFor(repo).execute(1, VALID_DTO);

      expect(repo.resetLoginLock).toHaveBeenCalledWith(1);
      expect(repo.revokeAllRefreshTokens).toHaveBeenCalledWith(1);
    });

    it('nunca guarda la contraseña en claro', async () => {
      const repo = makeRepo(ACTIVE_USER);
      await useCaseFor(repo).execute(1, VALID_DTO);
      expect(repo.updatePassword).not.toHaveBeenCalledWith(
        1,
        VALID_DTO.newPassword,
      );
    });
  });

  describe('validación de forma (antes de tocar bcrypt)', () => {
    it('rechaza si la confirmación no coincide, sin comparar nada', async () => {
      const repo = makeRepo(ACTIVE_USER);
      await expect(
        useCaseFor(repo).execute(1, {
          ...VALID_DTO,
          confirmNewPassword: 'Otra-Password1!',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(compare).not.toHaveBeenCalled();
      expect(repo.findByIdForCredentials).not.toHaveBeenCalled();
    });

    it('rechaza reutilizar la contraseña actual, sin comparar nada', async () => {
      const repo = makeRepo(ACTIVE_USER);
      await expect(
        useCaseFor(repo).execute(1, {
          currentPassword: 'Actual-Password1!',
          newPassword: 'Actual-Password1!',
          confirmNewPassword: 'Actual-Password1!',
        }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(compare).not.toHaveBeenCalled();
    });
  });

  describe('resistencia a oráculo de timing y enumeración', () => {
    it('si el usuario no existe compara igualmente contra el hash señuelo', async () => {
      const repo = makeRepo(null);
      await expect(
        useCaseFor(repo).execute(999, VALID_DTO),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(compare).toHaveBeenCalledWith(
        VALID_DTO.currentPassword,
        DECOY_PASSWORD_HASH,
      );
    });

    it('un usuario sin passwordHash (alta por invitación) también usa el señuelo', async () => {
      const repo = makeRepo({ id: 1, passwordHash: null, lockedUntil: null });
      await expect(
        useCaseFor(repo).execute(1, VALID_DTO),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(compare).toHaveBeenCalledWith(
        VALID_DTO.currentPassword,
        DECOY_PASSWORD_HASH,
      );
      expect(repo.updatePassword).not.toHaveBeenCalled();
    });

    it('el mensaje es el mismo exista o no la cuenta', async () => {
      compare.mockResolvedValue(false);
      const inexistente = useCaseFor(makeRepo(null)).execute(9, VALID_DTO);
      const existente = useCaseFor(makeRepo(ACTIVE_USER)).execute(1, VALID_DTO);

      await expect(inexistente).rejects.toThrow('La contraseña actual no es correcta');
      await expect(existente).rejects.toThrow('La contraseña actual no es correcta');
    });
  });

  describe('bloqueo por intentos fallidos', () => {
    it('una contraseña actual incorrecta registra el intento fallido', async () => {
      compare.mockResolvedValue(false);
      const repo = makeRepo(ACTIVE_USER);

      await expect(
        useCaseFor(repo).execute(1, VALID_DTO),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(repo.registerFailedLogin).toHaveBeenCalledWith(
        1,
        5,
        15 * 60 * 1000,
      );
      expect(repo.updatePassword).not.toHaveBeenCalled();
      expect(repo.revokeAllRefreshTokens).not.toHaveBeenCalled();
    });

    it('no registra intentos contra un usuario inexistente (no crea filas)', async () => {
      compare.mockResolvedValue(false);
      const repo = makeRepo(null);
      await expect(useCaseFor(repo).execute(9, VALID_DTO)).rejects.toThrow();
      expect(repo.registerFailedLogin).not.toHaveBeenCalled();
    });

    it('una cuenta bloqueada no puede cambiar la contraseña ni con la correcta', async () => {
      const repo = makeRepo({
        ...ACTIVE_USER,
        lockedUntil: new Date(Date.now() + 60_000),
      });

      await expect(
        useCaseFor(repo).execute(1, VALID_DTO),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repo.updatePassword).not.toHaveBeenCalled();
    });

    it('un bloqueo ya vencido no impide el cambio', async () => {
      const repo = makeRepo({
        ...ACTIVE_USER,
        lockedUntil: new Date(Date.now() - 60_000),
      });

      await expect(useCaseFor(repo).execute(1, VALID_DTO)).resolves.toEqual({
        id: 1,
        passwordChanged: true,
      });
    });
  });

  it('answers a wrong current password with 400, not 401, so the session is kept', async () => {
    const repo = makeRepo({ id: 1, passwordHash: 'hash', lockedUntil: null });
    compare.mockReset().mockResolvedValueOnce(false);
    const error = await useCaseFor(repo)
      .execute(1, VALID_DTO)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as BadRequestException).getStatus()).toBe(400);
    expect((error as BadRequestException).getResponse()).toMatchObject({
      code: 'current_password_invalid',
    });
  });
});
