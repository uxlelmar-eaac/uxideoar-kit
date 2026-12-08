/**
 * Configuración central de marca (branding).
 *
 * Regla del template: el nombre del proyecto NO debe estar hardcodeado en ningún
 * `.ts`. Todo texto visible para el usuario final (asuntos de correo, plantillas
 * HTML, títulos) debe leerse desde aquí, y aquí desde variables de entorno.
 *
 * Al clonar el template basta con definir estas variables en el `.env`; no hace
 * falta tocar código.
 *
 * Todas son opcionales y tienen un valor por defecto neutro, para que la app
 * arranque sin configuración de marca en desarrollo.
 */
export const branding = {
  /** Nombre visible de la aplicación (asuntos de correo, títulos, footer). */
  appName: process.env.APP_NAME ?? 'Uxideoar',
  /** Identificador en kebab-case (nombres de contenedor, redes, rutas). */
  appSlug: process.env.APP_SLUG ?? 'uxideoar',
  /** Lema corto bajo el título en las cabeceras de correo. Vacío = no se pinta. */
  appTagline: process.env.APP_TAGLINE ?? '',
  /** URL pública del frontend (enlaces en correos). */
  publicUrl: process.env.PUBLIC_URL ?? 'http://localhost:3005',
  /** Email de soporte mostrado en el pie de los correos. Vacío = no se pinta. */
  supportEmail: process.env.SUPPORT_EMAIL ?? '',
  /**
   * URL absoluta del logo embebido en los correos. Vacío = no se pinta la imagen.
   * NUNCA definas aquí un fallback a un CDN de terceros.
   */
  emailLogoUrl: process.env.EMAIL_LOGO_URL ?? '',
} as const;

export type Branding = typeof branding;
