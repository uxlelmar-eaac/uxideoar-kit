'use client';

import Script from 'next/script';

interface GoogleAnalyticsProps {
  /** ID de medición (G-XXXXXXXXXX). Si falta, el componente no renderiza nada. */
  GA_MEASUREMENT_ID?: string;
}

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

/**
 * Carga Google Analytics SOLO si hay un ID configurado.
 * Sin `NEXT_PUBLIC_GA_MEASUREMENT_ID` no se inyecta ningún script: nada de
 * peticiones a googletagmanager ni de IDs de relleno en producción.
 */
export function GoogleAnalytics({ GA_MEASUREMENT_ID }: GoogleAnalyticsProps) {
  if (!GA_MEASUREMENT_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', '${GA_MEASUREMENT_ID}');
        `}
      </Script>
    </>
  );
}

/** Vacío si no está configurado: nunca un ID de ejemplo. */
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || undefined;
