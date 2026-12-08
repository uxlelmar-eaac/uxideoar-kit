import type { Metadata, Viewport } from 'next';
import { siteConfig } from '@/site.config';
import { variablesMeta } from './variables';

const indexable = siteConfig.allowIndexing;

export const defaultMetadata: Metadata = {
  title: {
    default: variablesMeta.seo.BASE_TITLE,
    template: `%s · ${variablesMeta.seo.BASE_SITE_NAME}`,
  },
  description: variablesMeta.seo.BASE_DESCRIPTION,
  metadataBase: new URL(variablesMeta.urls.BASE_URL),

  // SEO general
  keywords:
    variablesMeta.seo.BASE_KEYWORDS.length > 0
      ? [...variablesMeta.seo.BASE_KEYWORDS]
      : undefined,
  authors: [{ name: variablesMeta.seo.BASE_AUTHOR }],
  creator: variablesMeta.seo.BASE_CREATOR,
  publisher: variablesMeta.seo.BASE_PUBLISHER,
  applicationName: variablesMeta.seo.BASE_SITE_NAME,
  generator: 'Next.js',

  // Indexación controlada por NEXT_PUBLIC_ALLOW_INDEXING (ver site.config.ts).
  // Debe ir siempre alineada con app/robots.ts y con la cabecera X-Robots-Tag
  // de next.config.ts.
  robots: {
    index: indexable,
    follow: indexable,
    googleBot: {
      index: indexable,
      follow: indexable,
      noimageindex: !indexable,
    },
  },

  alternates: {
    canonical: variablesMeta.urls.CANONICAL,
    languages: variablesMeta.alternates.LANGUAGES,
  },

  // Open Graph
  openGraph: {
    title: variablesMeta.seo.BASE_TITLE,
    description: variablesMeta.seo.BASE_DESCRIPTION,
    siteName: variablesMeta.seo.BASE_SITE_NAME,
    locale: variablesMeta.seo.BASE_LOCALE,
    type: 'website',
    url: variablesMeta.urls.BASE_URL,
    images: [
      {
        url: variablesMeta.urls.OG_IMAGE,
        width: 1200,
        height: 630,
        alt: variablesMeta.openGraph.OG_IMAGE_ALT,
      },
    ],
  },

  // Twitter Card
  twitter: {
    card: 'summary_large_image',
    title: variablesMeta.seo.BASE_TITLE,
    description: variablesMeta.seo.BASE_DESCRIPTION,
    images: [variablesMeta.urls.TWITTER_IMAGE],
  },

  // Iconos y PWA
  icons: {
    icon: variablesMeta.icons.FAVICON,
    apple: variablesMeta.icons.APPLE_ICON,
  },
  manifest: variablesMeta.icons.MANIFEST,
};

/**
 * Viewport como OBJETO `Viewport` de Next (antes era un string, por lo que el
 * <meta name="viewport"> NUNCA se emitía y la app no escalaba en móvil).
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: variablesMeta.seo.BASE_THEME_COLOR,
};
