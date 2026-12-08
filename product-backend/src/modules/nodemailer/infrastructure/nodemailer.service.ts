import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { branding } from '../../../common/config/branding';
import type { IEmailSender } from '../contracts/email-sender.interface';
import { accessInvitation } from '../templates/access-invitation';
import { emailVerificationCode } from '../templates/email-verification-code';
import { createSmtpTransportFromEnv } from './nodemailer-transport.factory';

interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
}

@Injectable()
export class NodemailerService implements IEmailSender {
  private readonly logger = new Logger(NodemailerService.name);
  private transporter: ReturnType<typeof createSmtpTransportFromEnv>;

  constructor() {
    this.transporter = createSmtpTransportFromEnv();
  }

  async sendMail({ to, subject, html }: SendMailOptions): Promise<void> {
    try {
      await this.transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to,
        subject,
        html,
      });
      this.logger.log(`Correo enviado a ${to} con asunto '${subject}'`);
    } catch (error) {
      this.logger.error(
        `Error enviando correo: ${error instanceof Error ? error.message : 'Error desconocido'}`,
      );
      throw new InternalServerErrorException('No se pudo enviar el correo');
    }
  }

  async sendEmailVerificationCode({
    to,
    code,
  }: {
    to: string;
    code: string;
  }): Promise<void> {
    const html = emailVerificationCode({ email: to, code });
    await this.sendMail({
      to,
      // El nombre del proyecto viene del branding, nunca hardcodeado.
      subject: `Código de verificación - ${branding.appName}`,
      html,
    });
  }

  async sendAccessInvitation({
    to,
    name,
    temporaryPassword,
  }: {
    to: string;
    name?: string | null;
    temporaryPassword: string;
  }): Promise<void> {
    await this.sendMail({
      to,
      subject: `Tu acceso a ${branding.appName}`,
      html: accessInvitation({ email: to, name, temporaryPassword }),
    });
  }
}
