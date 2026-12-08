import { BadRequestException, Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import {
  BCRYPT_ROUNDS,
  DECOY_PASSWORD_HASH,
} from '../../../../common/domain/password-policy';
import { ChangePasswordDto } from '../../contracts/change-password.dto';
import { UsersRepository } from '../../infrastructure/users.repository';

/**
 * Mismo mecanismo anti fuerza bruta que el login: el cambio de contraseña no
 * puede usarse como oráculo para adivinar la contraseña actual.
 */
const MAX_PASSWORD_ATTEMPTS = 5;
const PASSWORD_LOCK_MS = 15 * 60 * 1000; // 15 minutos

/**
 * 400, never 401: the session is valid, only the typed password is wrong. A 401
 * makes the web client try to refresh the session and send the user to /login,
 * losing the form and the message. Same text when locked: no hint either way.
 */
const wrongCurrentPassword = () =>
  new BadRequestException({
    code: 'current_password_invalid',
    message:
      'La contraseña actual no es correcta (o hubo demasiados intentos: espera 15 minutos).',
  });

@Injectable()
export class ChangePasswordUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(id: number, changePasswordDto: ChangePasswordDto) {
    const { currentPassword, newPassword, confirmNewPassword } =
      changePasswordDto;

    // La validación de forma va ANTES del bcrypt.compare: así un 400 nunca
    // aporta información sobre la contraseña actual.
    if (newPassword !== confirmNewPassword) {
      throw new BadRequestException('Las nuevas contraseñas no coinciden');
    }
    if (newPassword === currentPassword) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta de la actual',
      );
    }

    const user = await this.usersRepository.findByIdForCredentials(id);

    // Contra un hash señuelo cuando no hay usuario/hash: coste constante y
    // respuesta genérica (no distingue "no existe" de "no coincide").
    const hash = user?.passwordHash ?? DECOY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(currentPassword, hash);

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw wrongCurrentPassword();
    }

    if (!user || !user.passwordHash || !isMatch) {
      if (user) {
        // Registra el intento fallido y bloquea la cuenta igual que el login.
        await this.usersRepository.registerFailedLogin(
          user.id,
          MAX_PASSWORD_ATTEMPTS,
          PASSWORD_LOCK_MS,
        );
      }
      throw wrongCurrentPassword();
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await this.usersRepository.updatePassword(id, newHash);
    await this.usersRepository.resetLoginLock(id);
    // Cambiar la contraseña cierra todas las sesiones abiertas.
    await this.usersRepository.revokeAllRefreshTokens(id);
    return { id, passwordChanged: true };
  }
}
