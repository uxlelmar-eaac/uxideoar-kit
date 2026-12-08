import { Injectable } from '@nestjs/common';
import { MAX_VERIFICATION_ATTEMPTS } from '../../domain/email-verification.policy';
import { UsersRepository } from '../../infrastructure/users.repository';
import { normalizeEmailForLookup } from '../../sanitization/normalize-email';

@Injectable()
export class ConfirmEmailVerificationUseCase {
  constructor(private readonly usersRepository: UsersRepository) {}

  async execute(email: string, code: string): Promise<boolean> {
    const normalized = normalizeEmailForLookup(email);
    const user = await this.usersRepository.findByEmailWithDeletion(normalized);
    if (!user || user.isDeleted) return false;

    // Solo el último código activo es válido; limita intentos (anti fuerza bruta).
    const latest = await this.usersRepository.findLatestActiveVerificationCode(
      user.id,
    );
    if (!latest) return false;
    if (latest.attempts >= MAX_VERIFICATION_ATTEMPTS) return false;

    if (latest.code !== code) {
      await this.usersRepository.incrementVerificationAttempts(latest.id);
      return false;
    }

    await this.usersRepository.markEmailVerificationCodeAsUsed(latest.id);
    await this.usersRepository.updateUser(user.id, { isEmailVerified: true });
    return true;
  }
}
