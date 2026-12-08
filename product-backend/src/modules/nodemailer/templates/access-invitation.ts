import { branding } from '../../../common/config/branding';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Correo de acceso para una cuenta creada por el ROOT: enlace de entrada,
 * correo y contraseña temporal. Los valores interpolados se escapan.
 */
export function accessInvitation(params: {
  email: string;
  name?: string | null;
  temporaryPassword: string;
}): string {
  const appName = escapeHtml(branding.appName);
  const loginUrl = escapeHtml(`${branding.publicUrl.replace(/\/+$/, '')}/login`);
  const greeting = escapeHtml(params.name?.trim() || params.email);
  return [
    `<p>Hola ${greeting},</p>`,
    `<p>Te crearon una cuenta en ${appName} para hacer videos a partir de un tema o un enlace.</p>`,
    `<p>Entra en <a href="${loginUrl}">${loginUrl}</a> con estos datos:</p>`,
    `<p>Correo: <strong>${escapeHtml(params.email)}</strong><br>`,
    `Contraseña temporal: <strong>${escapeHtml(params.temporaryPassword)}</strong></p>`,
    `<p>Cámbiala en tu perfil después de entrar. Para crear videos, conecta tu llave de IA o tu suscripción en «Conexiones de IA».</p>`,
    `<p>Si no esperabas este correo, ignóralo.</p>`,
  ].join('\n');
}
