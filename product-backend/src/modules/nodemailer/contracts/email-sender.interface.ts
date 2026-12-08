/**
 * Puerto de envío de correo (DIP). Implementación en `infrastructure/`.
 */
export interface IEmailSender {
  sendEmailVerificationCode(params: {
    to: string;
    code: string;
  }): Promise<void>;
  sendAccessInvitation(params: {
    to: string;
    name?: string | null;
    temporaryPassword: string;
  }): Promise<void>;
}
