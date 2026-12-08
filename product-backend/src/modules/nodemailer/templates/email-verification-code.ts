import { branding } from '../../../common/config/branding';

/** Escapa texto para interpolarlo en HTML sin romper el marcado. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Plantilla del correo con el código de verificación de email.
 *
 * El nombre del proyecto viene del branding, nunca hardcodeado. Los valores
 * interpolados se escapan para no romper el HTML.
 */
export function emailVerificationCode(params: {
  email: string;
  code: string;
}): string {
  const appName = escapeHtml(branding.appName);
  const email = escapeHtml(params.email);
  const code = escapeHtml(params.code);
  return [
    `<p>Hola ${email},</p>`,
    `<p>Tu código de verificación de ${appName} es:</p>`,
    `<p><strong>${code}</strong></p>`,
    `<p>Si no solicitaste este código, ignora este mensaje.</p>`,
  ].join('\n');
}
