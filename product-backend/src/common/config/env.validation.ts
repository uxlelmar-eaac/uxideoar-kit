import { z } from 'zod';
import { LOG_LEVELS } from './log-level';
import { findSidecarTokenIssues } from './sidecar-env.rules';
import {
  reconcileRetiredRootSeed,
  reconcileRootSeedAliases,
} from './root-seed-aliases';

/**
 * Validación de entorno (se ejecuta en `ConfigModule.forRoot({ validate })`).
 *
 * Reglas:
 * - Declara TODAS las variables que el código lee vía `process.env`, para que
 *   `ConfigService` no las descarte silenciosamente.
 * - `.passthrough()` conserva variables de despliegue no declaradas (STRIPE_*,
 *   CLOUDINARY_*, …) en lugar de eliminarlas del store de configuración.
 * - Prefijo de seed del usuario raíz: `SUR_SEED_*` (SUR = Super User Root).
 *   Se acepta el alias antiguo `SUR_*` (DEPRECADO) y se sincroniza con él.
 *   `ROOT_SEED_*` (retirado) se migra a `SUR_SEED_*` con aviso.
 */

const MIN_SECRET_LENGTH = 32;

/** Longitud mínima de los secretos JWT (entropía razonable para HS256). */
const jwtSecret = (name: string) =>
  z
    .string()
    .min(
      MIN_SECRET_LENGTH,
      `${name} debe tener al menos ${MIN_SECRET_LENGTH} caracteres`,
    );

const optionalString = z.string().optional();

/** Número entero positivo opcional (límites y ventanas configurables). */
const optionalCount = z.coerce.number().int().min(0).optional();

/** Llave de cifrado de `.env.example`: copiarla dejaría las llaves de IA legibles. */
const PLACEHOLDER_AI_SECRET_KEYS = new Set([
  'cambia_esto_por_una_llave_de_cifrado_larga_y_aleatoria',
]);

/**
 * Valores de relleno que viajan en `.env.example`.
 *
 * La longitud mínima NO alcanza como única defensa: el placeholder de ejemplo
 * (43 caracteres) la supera, así que copiar la plantilla a producción dejaba un
 * secreto de firma público (tokens falsificables). Se rechazan explícitamente.
 * La comparación es sobre el valor normalizado (trim + minúsculas).
 */
const PLACEHOLDER_JWT_SECRETS = new Set([
  'cambia_esto_por_un_secreto_largo_y_aleatorio',
  'cambia_esto_por_otro_secreto_distinto',
]);

/** Contraseña de relleno del ROOT sembrado, presente en `.env.example`. */
const PLACEHOLDER_ROOT_PASSWORDS = new Set(['changeme1!aa']);

const normalizeSecret = (value: string): string => value.trim().toLowerCase();

const envSchema = z
  .object({
    // --- Runtime -----------------------------------------------------------
    NODE_ENV: z
      .enum(['development', 'production', 'test'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(4005),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    ALLOWED_ORIGINS: optionalString,
    // Saltos de proxy confiables para la IP real del cliente (Express).
    TRUST_PROXY: optionalString,
    // Requests per minute and client for endpoints without their own limit.
    RATE_LIMIT_PER_MINUTE: optionalCount,

    // DEPRECADO: los logs van siempre a stdout; el runtime del contenedor los
    // recoge. Se mantiene declarada solo para no romper .env existentes.
    DOCKER_ENV: optionalString,

    // --- Base de datos -----------------------------------------------------
    DATABASE_URL: z.string().min(1, 'DATABASE_URL es obligatoria'),

    // --- JWT ---------------------------------------------------------------
    JWT_SECRET: jwtSecret('JWT_SECRET'),
    JWT_REFRESH_SECRET: jwtSecret('JWT_REFRESH_SECRET'),
    JWT_EXPIRATION: optionalString,
    JWT_REFRESH_EXPIRATION: optionalString,

    // --- Seed obligatorio del usuario ROOT ---------------------------------
    // Nombres canónicos.
    SUR_SEED_EMAIL: z.email('SUR_SEED_EMAIL debe ser un email válido'),
    SUR_SEED_PASSWORD: z
      .string()
      .min(1, 'SUR_SEED_PASSWORD es obligatoria para el seed de arranque'),
    SUR_SEED_USERNAME: optionalString,
    SUR_SEED_NAME: optionalString,
    // Alias DEPRECADOS (se rellenan automáticamente desde los canónicos).
    SUR_EMAIL: optionalString,
    SUR_PASSWORD: optionalString,
    SUR_USERNAME: optionalString,

    // --- SMTP / notificaciones --------------------------------------------
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().positive().optional(),
    SMTP_SECURE: optionalString.transform(v => v === 'true'),
    SMTP_USER: optionalString,
    SMTP_PASS: optionalString,
    SMTP_FROM: optionalString,
    EMAIL_LOGO_URL: optionalString,

    // --- Identidad de la aplicación (ver common/config/branding.ts) ---
    APP_NAME: optionalString,
    APP_SLUG: optionalString,
    APP_TAGLINE: optionalString,
    PUBLIC_URL: optionalString,
    SUPPORT_EMAIL: optionalString,

    // --- Sign-up -----------------------------------------------------------
    // Only `true` opens POST /auth/register; by default ROOT invites users.
    AUTH_REGISTRATION_ENABLED: optionalString,

    // --- Conexiones de IA --------------------------------------------------
    AI_SECRET_KEY: optionalString,
    // Panel al que vuelve el navegador tras el inicio de sesión del proveedor.
    // Sin ella se usa el primer origen de ALLOWED_ORIGINS.
    FRONTEND_URL: optionalString,
    // Cliente OAuth "Aplicación web" de Google Cloud. Las tres o ninguna.
    GOOGLE_OAUTH_CLIENT_ID: optionalString,
    GOOGLE_OAUTH_CLIENT_SECRET: optionalString,
    GOOGLE_OAUTH_REDIRECT_URI: optionalString,
    // Agentes por suscripción: lista separada por comas, `all` o `none`.
    AI_SUBSCRIPTION_AGENTS: optionalString,
    AI_AGENTS_HOME: optionalString,
    AI_AGENTS_SCRIPT: optionalString,

    // --- Render y almacenamiento ------------------------------------------
    RENDER_WORKER_ENABLED: optionalString,
    RENDER_WORKSPACE_DIR: optionalString,
    RENDER_TTS_BIN: optionalString,
    RENDER_VOICE: optionalString,
    RENDER_FONT_FILE: optionalString,
    RENDER_MAX_OPEN_JOBS_PER_USER: optionalCount,
    RENDER_MAX_VIDEO_SECONDS: optionalCount,
    RENDER_RETENTION_DAYS: optionalCount,
    RENDER_STALE_MINUTES: optionalCount,
    GPU_DAILY_CLIPS_PER_USER: optionalCount,
    ASSETS_DIR: optionalString,
    STUDIO_STORAGE_DIR: optionalString,
    AVATARS_STORAGE_DIR: optionalString,
    SUBTITLE_FONTS_DIR: optionalString,
    SUBTITLE_FONTS_STORAGE_DIR: optionalString,
    /** Raíz única del multimedia local (`var/media` o `/data/media`). */
    STORAGE_LOCAL_DIR: optionalString,

    // Cloudflare R2 (mismo contrato que uxinvitar / uxfitnessar).
    // `local` = disco (dev/Kit); `r2` exige CLOUDFLARE_R2_*.
    STORAGE_DRIVER: z.enum(['local', 'r2']).default('local'),
    CLOUDFLARE_R2_ACCOUNT_ID: optionalString,
    CLOUDFLARE_R2_ACCESS_KEY_ID: optionalString,
    CLOUDFLARE_R2_SECRET_ACCESS_KEY: optionalString,
    CLOUDFLARE_R2_BUCKET: optionalString,
    /** Dominio público/CDN. No uses *.r2.cloudflarestorage.com. */
    CLOUDFLARE_R2_PUBLIC_URL: optionalString,
    CLOUDFLARE_R2_TLS_MAX: optionalString,
    CLOUDFLARE_R2_FETCH_HANDLER: optionalString,

    // --- Modo HTTP local (Kit en 127.0.0.1, sin TLS) -----------------------
    // En VPS público con HTTPS no se definen y todo queda igual que siempre.
    // `Cookie del token`: 'false' solo en Kit local (http://127.0.0.1).
    COOKIE_SECURE: optionalString,
    // Quita upgrade-insecure-requests y HSTS cuando la UI llega por HTTP claro.
    LOCAL_HTTP_MODE: optionalString,
    // Kit local: sin login; identidad = usuario SUR_SEED_* en cada petición.
    KIT_LOCAL_MODE: optionalString,
  })

  // Variables de despliegue no leídas por `src/` (Stripe, Cloudinary, Gotenberg…)
  // se conservan tal cual en lugar de descartarse.
  .passthrough()
  .superRefine((env, ctx) => {
    for (const issue of findSidecarTokenIssues(env)) {
      ctx.addIssue({ code: 'custom', path: [issue.variable], message: issue.message });
    }
    const googleOAuth = [
      env.GOOGLE_OAUTH_CLIENT_ID,
      env.GOOGLE_OAUTH_CLIENT_SECRET,
      env.GOOGLE_OAUTH_REDIRECT_URI,
    ].filter(value => (value ?? '').trim().length > 0).length;
    if (googleOAuth !== 0 && googleOAuth !== 3) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_OAUTH_CLIENT_ID'],
        message:
          'GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET y GOOGLE_OAUTH_REDIRECT_URI van juntas: define las tres o ninguna.',
      });
    }
    if (
      env.GOOGLE_OAUTH_REDIRECT_URI &&
      !/^https?:\/\/.+\/ai\/oauth\/google\/callback$/.test(env.GOOGLE_OAUTH_REDIRECT_URI.trim())
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['GOOGLE_OAUTH_REDIRECT_URI'],
        message:
          'GOOGLE_OAUTH_REDIRECT_URI debe apuntar a <API>/ai/oauth/google/callback.',
      });
    }

    const aiKey = (env.AI_SECRET_KEY ?? '').trim();
    if (env.NODE_ENV === 'production' && aiKey.length < MIN_SECRET_LENGTH) {
      ctx.addIssue({
        code: 'custom',
        path: ['AI_SECRET_KEY'],
        message: `AI_SECRET_KEY es obligatoria en producción (al menos ${MIN_SECRET_LENGTH} caracteres): cifra las llaves de IA de los usuarios.`,
      });
    }
    if (PLACEHOLDER_AI_SECRET_KEYS.has(normalizeSecret(aiKey))) {
      ctx.addIssue({
        code: 'custom',
        path: ['AI_SECRET_KEY'],
        message:
          'AI_SECRET_KEY sigue siendo el valor de relleno de .env.example. Genera una llave real (p. ej. `openssl rand -base64 48`).',
      });
    }

    if (env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message:
          'JWT_REFRESH_SECRET debe ser distinto de JWT_SECRET (si coinciden, un access token vale como refresh token)',
      });
    }

    if (PLACEHOLDER_JWT_SECRETS.has(normalizeSecret(env.JWT_SECRET))) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message:
          'JWT_SECRET sigue siendo el valor de relleno de .env.example. Genera un secreto aleatorio real (p. ej. `openssl rand -base64 48`).',
      });
    }

    if (PLACEHOLDER_JWT_SECRETS.has(normalizeSecret(env.JWT_REFRESH_SECRET))) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message:
          'JWT_REFRESH_SECRET sigue siendo el valor de relleno de .env.example. Genera un secreto aleatorio real distinto del de acceso.',
      });
    }

    if (
      PLACEHOLDER_ROOT_PASSWORDS.has(normalizeSecret(env.SUR_SEED_PASSWORD))
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['SUR_SEED_PASSWORD'],
        message:
          'SUR_SEED_PASSWORD sigue siendo el valor de relleno de .env.example. Define una contraseña real para el ROOT sembrado.',
      });
    }

    if (env.STORAGE_DRIVER === 'r2') {
      for (const key of [
        'CLOUDFLARE_R2_ACCOUNT_ID',
        'CLOUDFLARE_R2_ACCESS_KEY_ID',
        'CLOUDFLARE_R2_SECRET_ACCESS_KEY',
        'CLOUDFLARE_R2_BUCKET',
      ] as const) {
        if (!(env[key] ?? '').trim()) {
          ctx.addIssue({
            code: 'custom',
            path: [key],
            message: `${key} es obligatorio cuando STORAGE_DRIVER=r2`,
          });
        }
      }
      const publicUrl = (env.CLOUDFLARE_R2_PUBLIC_URL ?? '').trim();
      if (publicUrl.includes('r2.cloudflarestorage.com')) {
        ctx.addIssue({
          code: 'custom',
          path: ['CLOUDFLARE_R2_PUBLIC_URL'],
          message:
            'CLOUDFLARE_R2_PUBLIC_URL no debe ser *.r2.cloudflarestorage.com (API S3). Usa el dominio público del bucket (r2.dev o custom).',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const merged = reconcileRetiredRootSeed(
    reconcileRootSeedAliases({ ...process.env, ...config }),
  );
  const result = envSchema.safeParse(merged);

  if (!result.success) {
    throw new Error(
      `Configuración de entorno inválida: ${JSON.stringify(
        z.flattenError(result.error).fieldErrors,
        null,
        2,
      )}`,
    );
  }

  return result.data;
}
