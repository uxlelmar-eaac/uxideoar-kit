import type { NextConfig } from 'next';
import withPWAInit from '@ducanh2912/next-pwa';
import pkg from './package.json' with { type: 'json' };

const isProd = process.env.NODE_ENV === 'production';

/** Igual que en src/site.config.ts: '1' | 'true' | 'yes' | 'on' activan la bandera. */
const flag = (v: string | undefined, fallback = false): boolean => {
  const s = v?.trim().toLowerCase();
  if (!s) return fallback;
  return s === '1' || s === 'true' || s === 'yes' || s === 'on';
};

/**
 * Indexación por buscadores. Por defecto DESACTIVADA (es una plantilla / staging).
 * Ponla a `true` SOLO en el despliegue público real. La misma variable gobierna
 * `src/app/robots.ts` y la metadata `robots`, así que las tres capas no pueden
 * contradecirse.
 */
const allowIndexing = flag(process.env.NEXT_PUBLIC_ALLOW_INDEXING, false);

/**
 * Modo HTTP local del Kit: la UI llega por `http://127.0.0.1` sin TLS. Quitar
 * `upgrade-insecure-requests` y HSTS evita que Safari/Firefox redirijan o
 * bloqueen recursos hacia un HTTPS que no existe. En el despliegue público
 * (variable ausente o `false`) la política se mantiene tal cual.
 */
const localHttpMode = flag(process.env.NEXT_PUBLIC_LOCAL_HTTP_MODE, false);

/** Origen del backend: hace falta en connect-src de la CSP. */
const backendOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_URL_BACK ?? 'http://localhost:4005').origin;
  } catch {
    return 'http://localhost:4005';
  }
})();

/** Solo se abren los dominios de Analytics si realmente hay un ID configurado. */
const gaEnabled = Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim());
const gaScript = gaEnabled ? ' https://www.googletagmanager.com' : '';
const gaConnect = gaEnabled
  ? ' https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com'
  : '';
const gaImg = gaEnabled
  ? ' https://www.googletagmanager.com https://www.google-analytics.com'
  : '';

/**
 * Content-Security-Policy.
 *
 * Estado actual: restrictiva pero funcional sin nonce.
 *  · style-src necesita 'unsafe-inline' porque Next inyecta <style> en línea
 *    (CSS Modules en dev, critters en prod) y el ThemeProvider emite un <style>
 *    con la paleta del usuario.
 *  · script-src necesita 'unsafe-inline' porque el bootstrap de hidratación de
 *    Next va en <script> en línea sin nonce.
 *  · En desarrollo hace falta además 'unsafe-eval' (React Refresh / Turbopack)
 *    y ws: para el hot reload.
 *
 * TODO (endurecer): eliminar 'unsafe-inline' de script-src generando un nonce
 * por petición en `src/middleware.ts` (`crypto.randomUUID()` → cabecera `x-nonce`),
 * propagándolo a la CSP de la respuesta y leyéndolo en el layout con
 * `headers().get('x-nonce')` para pasárselo a <Script nonce={...}> y al <style>
 * del ThemeProvider. Con nonce se puede usar además 'strict-dynamic'. Requiere
 * tocar middleware.ts, por eso no se hace aquí.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isProd ? '' : " 'unsafe-eval'"}${gaScript}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${gaImg}`,
  "font-src 'self' data:",
  `connect-src 'self' ${backendOrigin}${gaConnect}${isProd ? '' : ' ws: wss:'}`,
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  ...(isProd && !localHttpMode ? ['upgrade-insecure-requests'] : []),
].join('; ');

/** Cabeceras de seguridad aplicadas a TODAS las respuestas. */
const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  // 2 años + preload: solo tiene efecto sobre HTTPS, es inocuo en local.
  // En modo HTTP local se omite por completo: HSTS convertiría el siguiente
  // intento de apertura de http://127.0.0.1 en una redirección a HTTPS.
  ...(localHttpMode
    ? []
    : [
        {
          key: 'Strict-Transport-Security',
          value: 'max-age=63072000; includeSubDomains; preload',
        },
      ]),
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  {
    key: 'Permissions-Policy',
    value: [
      'camera=()',
      'microphone=(self)',
      'geolocation=()',
      'payment=()',
      'usb=()',
      'magnetometer=()',
      'gyroscope=()',
      'accelerometer=()',
      'interest-cohort=()',
    ].join(', '),
  },
];

const withPWA = withPWAInit({
  dest: 'public',
  // Se desactiva en desarrollo (el SW rompe el hot reload) y se puede apagar
  // por completo con NEXT_PUBLIC_DISABLE_PWA=true.
  disable: !isProd || flag(process.env.NEXT_PUBLIC_DISABLE_PWA, false),
  register: true,
  cacheOnFrontEndNav: false,
  aggressiveFrontEndNavCaching: false,
  scope: '/',
  // El manifest lo genera src/app/manifest.ts en /manifest.webmanifest.
  fallbacks: {},
});

const nextConfig: NextConfig = {
  // El build DEBE fallar si hay errores de lint (antes se ignoraban).
  reactStrictMode: true,

  // En dev, Next trata `localhost` y la IP de LAN como orígenes distintos.
  // Sin esto, al abrir http://192.168.x.x:3005 los chunks `/_next/*` pueden
  // bloquearse (aviso "Cross origin request detected") y la app se queda en
  // “Comprobando sesión…” sin hidratar el cliente.
  allowedDevOrigins: (() => {
    const hosts = new Set<string>(['127.0.0.1', 'localhost']);
    for (const raw of [
      process.env.NEXT_PUBLIC_SITE_URL,
      process.env.NEXT_PUBLIC_URL_FRONT,
      process.env.NEXT_PUBLIC_DEV_LAN_ORIGIN,
    ]) {
      if (!raw?.trim()) continue;
      try {
        hosts.add(new URL(raw.includes('://') ? raw : `http://${raw}`).hostname);
      } catch {
        hosts.add(raw.trim());
      }
    }
    return [...hosts];
  })(),

  // Salida autocontenida para contenedores.
  // OJO: con 'standalone' el arranque es `node .next/standalone/server.js`,
  // NO `next start`. El Dockerfile debe copiar .next/standalone y .next/static.
  output: 'standalone',

  // Expuesto al cliente para que site.config.ts muestre la versión real
  // (antes estaba hardcodeada y no coincidía con package.json).
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },

  compiler: {
    // Eliminar console.log en producción, conservando error y warn.
    removeConsole: isProd ? { exclude: ['error', 'warn'] } : false,
  },

  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60,
    // Sin CDN externo habilitado: la app solo sirve imágenes locales de /public.
    // Cuando haga falta un host remoto, se añade aquí y en `img-src` de la CSP.
    remotePatterns: [],
  },

  // La API se sirve bajo este path del propio origen: un solo puerto, sin CORS
  // y con la cookie de sesión viajando también para el video. `/auth/*` se
  // reescribe sin prefijo para conservar el alcance del cookie de refresh.
  async rewrites() {
    return [
      { source: '/auth/:path*', destination: `${backendOrigin}/auth/:path*` },
      { source: '/backend/:path*', destination: `${backendOrigin}/:path*` },
    ];
  },

  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          ...securityHeaders,
          // Solo se emite el noindex cuando la indexación está desactivada;
          // si se emitiera siempre contradiría a robots.ts.
          ...(allowIndexing
            ? []
            : [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]),
        ],
      },
      {
        // Assets con hash en el nombre: seguro cachear un año como inmutables.
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        // Imágenes de /public: no llevan hash, así que se revalidan a diario.
        source: '/:all*(svg|jpg|jpeg|png|webp|avif|ico|gif)',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=86400, must-revalidate' },
        ],
      },
      {
        // El service worker NUNCA debe cachearse: si no, la app queda congelada.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },

  async redirects() {
    return [
      { source: '/manage', destination: '/app', permanent: true },
      // `/admin` era el panel autenticado; ahora es `/app`. Se redirige para
      // que los enlaces viejos y los marcadores sigan funcionando.
      { source: '/admin', destination: '/app', permanent: false },
      { source: '/admin/:path*', destination: '/app/:path*', permanent: false },
      { source: '/manage/:path*', destination: '/app/:path*', permanent: true },
    ];
  },

  experimental: {
    // The `/backend` rewrite proxy cuts requests at 30 s by default and answers a
    // bare 500; AI calls (script review, research, audio) wait up to 10 minutes.
    proxyTimeout: 600_000,
    serverActions: {
      bodySizeLimit: '2mb',
    },
    optimizePackageImports: ['react-icons'],
  },

  logging: {
    fetches: {
      fullUrl: true,
    },
  },
};

export default withPWA(nextConfig);
