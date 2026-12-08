import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  canUserReceiveVerification,
  generateSixDigitVerificationCode,
  verificationCodeExpiresAt,
} from '../../domain/email-verification.policy';
import { UsersRepository } from '../../infrastructure/users.repository';
import { NotificationsIntegration } from '../../integrations/notifications.integration';
import { normalizeEmailForLookup } from '../../sanitization/normalize-email';

@Injectable()
export class RequestEmailVerificationUseCase {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly notificationsIntegration: NotificationsIntegration,
  ) {}

  async execute(email: string, expiresInMinutes = 15): Promise<void> {
    const normalized = normalizeEmailForLookup(email);
    const user = await this.usersRepository.findByEmailWithDeletion(normalized);
    const eligibility = canUserReceiveVerification(user);
    if (eligibility === 'missing') {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (eligibility === 'deleted') {
      throw new BadRequestException('Usuario eliminado lógicamente');
    }

    const code = generateSixDigitVerificationCode();
    const expiresAt = verificationCodeExpiresAt(expiresInMinutes);
    await this.usersRepository.createEmailVerificationCode(
      user!.id,
      code,
      expiresAt,
    );
    await this.notificationsIntegration.sendEmailVerificationCode({
      to: normalized,
      code,
    });
  }
}
