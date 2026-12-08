import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DECOY_PASSWORD_HASH } from '../../../../common/domain/password-policy';
import type { LoginSessionUser } from '../../../users/domain/user.interface';
import { normalizeEmailForLookup } from '../../../users/sanitization/normalize-email';
import { AccountLockedError } from '../../domain/account-locked.error';
import { UsersIntegration } from '../../integrations/users.integration';

/** Bloqueo de cuenta tras varios intentos fallidos (anti fuerza bruta). */
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000; // 15 minutos

@Injectable()
export class ValidateCredentialsUseCase {
  constructor(private readonly usersIntegration: UsersIntegration) {}

  async execute(email: string, password: string): Promise<LoginSessionUser | null> {
    const user = await this.usersIntegration.findByEmailForCredentials(
      normalizeEmailForLookup(email),
    );

    // Siempre se ejecuta un bcrypt.compare, exista o no la cuenta: si no, el
    // tiempo de respuesta delata qué emails están registrados.
    const hash = user?.passwordHash ?? DECOY_PASSWORD_HASH;
    const isMatch = await bcrypt.compare(password, hash);

    if (!user || !user.passwordHash) return null;

    // Contraseña incorrecta: 401 genérico, aunque la cuenta esté bloqueada, para
    // no confirmar que el email existe.
    if (!isMatch) {
      await this.usersIntegration.registerFailedLogin(
        user.id,
        MAX_LOGIN_ATTEMPTS,
        LOGIN_LOCK_MS,
      );
      return null;
    }

    // Contraseña correcta pero bloqueo vigente: aquí sí conviene decir la verdad
    // —quien acierta la contraseña ya sabe que la cuenta existe—, si no el
    // dueño cree que se equivocó al escribirla.
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      throw new AccountLockedError(user.lockedUntil);
    }

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.usersIntegration.resetLoginLock(user.id);
    }
    return user;
  }
}
