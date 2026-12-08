import type { MetadataRoute } from 'next';
import { siteConfig } from '@/site.config';

/**
 * robots.txt coherente con `NEXT_PUBLIC_ALLOW_INDEXING`:
 * la misma variable gobierna esta ruta, la metadata `robots` y la cabecera
 * `X-Robots-Tag` de next.config.ts. Por defecto la app NO se indexa.
 */
export default function robots(): MetadataRoute.Robots {
  if (!siteConfig.allowIndexing) {
    return {
      rules: { userAgent: '*', disallow: '/' },
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Los paneles autenticados nunca deben rastrearse.
      disallow: ['/app', '/manager', '/auditor', '/root', '/unauthorized'],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
    host: siteConfig.url,
  };
}
