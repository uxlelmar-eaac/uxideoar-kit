import { Inject, Injectable, Logger } from '@nestjs/common';
import type { IEmailSender } from '../../nodemailer/contracts/email-sender.interface';
import { EMAIL_SENDER } from '../../nodemailer/contracts/email-sender.token';

/**
 * Ventanilla root → correo. Enviar el acceso nunca tumba el alta: sin SMTP o
 * con un fallo de envío, el ROOT recibe `false` y comparte el acceso a mano.
 */
@Injectable()
export class RootNotificationsIntegration {
  private readonly logger = new Logger(RootNotificationsIntegration.name);

  constructor(@Inject(EMAIL_SENDER) private readonly emailSender: IEmailSender) {}

  async sendAccessInvitation(params: {
    to: string;
    name?: string | null;
    temporaryPassword: string;
  }): Promise<boolean> {
    if (!process.env.SMTP_HOST?.trim()) {
      this.logger.warn(`SMTP is not configured: access email to ${params.to} was not sent`);
      return false;
    }
    try {
      await this.emailSender.sendAccessInvitation(params);
      return true;
    } catch (error) {
      this.logger.warn(
        `Access email to ${params.to} failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }
}
