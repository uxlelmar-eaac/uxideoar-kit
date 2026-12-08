/**
 * Variables de metadatos derivadas EXCLUSIVAMENTE de `src/site.config.ts`.
 *
 * Este archivo no debe contener literales de marca: si necesitas cambiar el
 * nombre, el dominio o las imágenes sociales, hazlo en `site.config.ts` (o en
 * las variables de entorno `NEXT_PUBLIC_*` que este consume).
 */
import { openGraphLocale, siteConfig } from '@/site.config';

export const variablesMeta = {
  seo: {
    BASE_TITLE: siteConfig.title,
    BASE_FOCUS_DESCRIPTION: siteConfig.tagline,
    BASE_DESCRIPTION: siteConfig.description,
    /** Vacío por defecto: se rellena con NEXT_PUBLIC_SITE_KEYWORDS si aplica. */
    BASE_KEYWORDS: siteConfig.keywords,
    BASE_AUTHOR: siteConfig.organization,
    BASE_CREATOR: siteConfig.organization,
    BASE_PUBLISHER: siteConfig.organization,
    BASE_LOCALE: openGraphLocale,
    BASE_TYPE: 'website',
    BASE_SITE_NAME: siteConfig.name,
    BASE_THEME_COLOR: siteConfig.themeColor,
  },

  urls: {
    BASE_URL: siteConfig.url,
    OG_IMAGE: siteConfig.assets.ogImage,
    TWITTER_IMAGE: siteConfig.assets.ogImage,
    CANONICAL: siteConfig.url,
  },

  icons: {
    FAVICON: siteConfig.assets.favicon,
    APPLE_ICON: siteConfig.assets.appleIcon,
    MANIFEST: siteConfig.assets.manifest,
  },

  alternates: {
    LANGUAGES: {
      [siteConfig.locale]: siteConfig.url,
    } as Record<string, string>,
  },

  openGraph: {
    OG_TYPE: 'website',
    OG_IMAGE_ALT: `${siteConfig.name} — ${siteConfig.tagline}`,
    url: siteConfig.url,
    image: siteConfig.assets.ogImage,
  },

  twitter: {
    card: 'summary_large_image',
    image: siteConfig.assets.ogImage,
  },
} as const;
