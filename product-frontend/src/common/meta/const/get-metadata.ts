import type { Metadata } from 'next';
import { defaultMetadata } from './default-metadata';

type MetadataOverrides = Partial<Metadata>;

/**
 * Construye la metadata de una página partiendo de la de por defecto.
 * Hace merge superficial salvo en los objetos anidados que casi siempre se
 * quieren heredar parcialmente (openGraph, twitter, icons, alternates).
 *
 * Uso típico en un `page.tsx`:
 *   export const metadata = getPageMetadata({ title: 'Mi perfil' });
 */
export function getPageMetadata(overrides: MetadataOverrides = {}): Metadata {
  return {
    ...defaultMetadata,
    ...overrides,
    openGraph: {
      ...defaultMetadata.openGraph,
      ...overrides.openGraph,
    },
    twitter: {
      ...defaultMetadata.twitter,
      ...overrides.twitter,
    },
    icons: {
      ...((defaultMetadata.icons as object) ?? {}),
      ...((overrides.icons as object) ?? {}),
    },
    alternates: {
      ...(defaultMetadata.alternates ?? {}),
      ...(overrides.alternates ?? {}),
    },
  };
}
