import { Inject, Injectable } from '@nestjs/common';
import type { IEmailSender } from '../../nodemailer/contracts/email-sender.interface';
import { EMAIL_SENDER } from '../../nodemailer/contracts/email-sender.token';

/**
 * Ventanilla users → notificaciones (correo). `application/` no inyecta el token de email directamente.
 */
@Injectable()
export class NotificationsIntegration {
  constructor(
    @Inject(EMAIL_SENDER) private readonly emailSender: IEmailSender,
  ) {}

  sendEmailVerificationCode(params: { to: string; code: string }) {
    return this.emailSender.sendEmailVerificationCode(params);
  }
}
