import type { MetadataRoute } from 'next';
import { siteConfig } from '@/site.config';

/**
 * Manifest de la PWA generado desde `site.config.ts`.
 * Next lo publica en `/manifest.webmanifest`, que es la ruta declarada en
 * `defaultMetadata.manifest`. Antes se apuntaba a un `site.webmanifest`
 * inexistente, así que la PWA nunca era instalable.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.title,
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: siteConfig.themeColor,
    theme_color: siteConfig.themeColor,
    lang: siteConfig.locale,
    dir: 'ltr',
    icons: [
      { src: '/images/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/images/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/images/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
