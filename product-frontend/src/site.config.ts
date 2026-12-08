/**
 * FUENTE ÚNICA DE BRANDING DEL FRONT
 *
 * Todo el texto, URL o imagen que identifique al producto sale de aquí.
 * Ningún otro archivo debe escribir a mano el nombre del sitio, su dominio,
 * su autor ni sus imágenes sociales.
 *
 * Todo es configurable por variables de entorno `NEXT_PUBLIC_*` para que la
 * misma imagen de contenedor sirva a distintos despliegues. Los valores por
 * defecto son deliberadamente genéricos: esto es una plantilla.
 *
 * Recuerda: las variables `NEXT_PUBLIC_*` se incrustan en el bundle en tiempo
 * de build, así que deben estar presentes al construir la imagen.
 */

import { DEFAULT_PALETTE } from '@/common/theme/primitives';

/** Lee una env pública devolviendo el valor por defecto si viene vacía. */
function env(value: string | undefined, fallback: string): string {
  const v = value?.trim();
  return v ? v : fallback;
}

/** Interpreta una env pública como booleano ('1' | 'true' | 'yes'). */
function envFlag(value: string | undefined, fallback = false): boolean {
  const v = value?.trim().toLowerCase();
  if (!v) return fallback;
  return v === '1' || v === 'true' || v === 'yes' || v === 'on';
}

/** Normaliza una URL base quitando la barra final. */
function normalizeUrl(value: string): string {
  return value.replace(/\/+$/, '');
}

const SITE_NAME = env(process.env.NEXT_PUBLIC_SITE_NAME, 'Uxideoar');
const SITE_URL = normalizeUrl(
  env(process.env.NEXT_PUBLIC_SITE_URL, 'http://localhost:3005'),
);

export const siteConfig = {
  /** Nombre corto del producto (cabeceras, PWA, textos de UI). */
  name: SITE_NAME,
  /** Título por defecto de las páginas. */
  title: env(
    process.env.NEXT_PUBLIC_SITE_TITLE,
    `${SITE_NAME} · Panel de administración`,
  ),
  /** Descripción corta (SEO y tarjetas sociales). */
  description: env(
    process.env.NEXT_PUBLIC_SITE_DESCRIPTION,
    'Plataforma con autenticación, gestión de usuarios y paneles por rol.',
  ),
  /** Eslogan de una línea para cabeceras y meta description enfocada. */
  tagline: env(
    process.env.NEXT_PUBLIC_SITE_TAGLINE,
    'Autenticación, roles y panel de administración listos para producción.',
  ),
  /** Palabras clave. Vacío por defecto: una plantilla no debe posicionar. */
  keywords: env(process.env.NEXT_PUBLIC_SITE_KEYWORDS, '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean),

  /** Organización responsable (author / creator / publisher). */
  organization: env(process.env.NEXT_PUBLIC_SITE_ORGANIZATION, SITE_NAME),

  /** URL canónica pública del despliegue. */
  url: SITE_URL,
  /** Locale BCP-47 usado en <html lang> y en Open Graph. */
  locale: env(process.env.NEXT_PUBLIC_SITE_LOCALE, 'es-MX'),
  /** Color de marca para <meta name="theme-color">. */
  themeColor: env(process.env.NEXT_PUBLIC_SITE_THEME_COLOR, DEFAULT_PALETTE['--color-ink']),

  /** Versión mostrada en la UI; la inyecta el build desde package.json. */
  version: env(process.env.NEXT_PUBLIC_APP_VERSION, '0.1.0'),

  /**
   * Indexación por buscadores. Por defecto DESACTIVADA: una plantilla o un
   * entorno de staging nunca deben aparecer en Google. Actívala con
   * `NEXT_PUBLIC_ALLOW_INDEXING=true` solo en el despliegue público real.
   */
  allowIndexing: envFlag(process.env.NEXT_PUBLIC_ALLOW_INDEXING, false),

  /** Rutas de assets estáticos (todos existen en /public). */
  assets: {
    logo: '/images/logo.svg',
    /** Avatar por defecto cuando el usuario no tiene foto. */
    avatarFallback: '/images/user-default.svg',
    ogImage: '/images/og-default.png',
    favicon: '/favicon.ico',
    appleIcon: '/images/icons/apple-touch-icon.png',
    manifest: '/manifest.webmanifest',
  },
} as const;

/** Locale en formato Open Graph (`es_MX`). */
export const openGraphLocale = siteConfig.locale.replace('-', '_');

export type SiteConfig = typeof siteConfig;
