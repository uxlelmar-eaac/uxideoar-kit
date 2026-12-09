import { z } from 'zod';

/**
 * Esquema de variables del `.env` del Kit (el que consume Compose y el backend
 * del producto). Todo opcional con defaults: el archivo se genera completo en
 * el primer arranque, así que el esquema existe para validar lecturas y para
 * saber qué sincronizar sin pisar secretos.
 */

const optionalString = z.string().optional();
const optionalCount = z.coerce.number().int().min(0).optional();
const optionalPort = z.coerce.number().int().min(1024).max(65535).optional();

const sidecarUrl = z
  .string()
  .transform(value => value.trim())
  .optional();

export const kitEnvSchema = z.object({
  // Kit metadata
  KIT_VERSION: optionalString,
  KIT_REGISTRY: optionalString,
  KIT_UI_PORT: optionalPort,
  KIT_FRONTEND_INTERNAL_PORT: optionalPort,
  KIT_BIND_HOST: optionalString,
  KIT_API_PORT: optionalPort,
  KIT_PANEL_PORT: optionalPort,
  // Producto
  APP_NAME: optionalString,
  APP_SLUG: optionalString,
  PUBLIC_URL: optionalString,
  FRONTEND_URL: optionalString,
  ALLOWED_ORIGINS: optionalString,
  // Modo HTTP local
  LOCAL_HTTP_MODE: optionalString,
  COOKIE_SECURE: optionalString,
  AUTH_REGISTRATION_ENABLED: optionalString,
  LOG_LEVEL: optionalString,
  // Postgres
  POSTGRES_USER: optionalString,
  POSTGRES_PASSWORD: optionalString,
  POSTGRES_DB: optionalString,
  DATABASE_URL: optionalString,
  // Secretos
  JWT_SECRET: optionalString,
  JWT_REFRESH_SECRET: optionalString,
  JWT_EXPIRATION: optionalString,
  JWT_REFRESH_EXPIRATION: optionalString,
  AI_SECRET_KEY: optionalString,
  // ROOT sembrado
  SUR_SEED_EMAIL: optionalString,
  SUR_SEED_PASSWORD: optionalString,
  SUR_SEED_USERNAME: optionalString,
  SUR_SEED_NAME: optionalString,
  // Render y límites
  RUN_MIGRATIONS: optionalString,
  RENDER_WORKER_ENABLED: optionalString,
  RENDER_MAX_OPEN_JOBS_PER_USER: optionalCount,
  RENDER_MAX_VIDEO_SECONDS: optionalCount,
  RENDER_RETENTION_DAYS: optionalCount,
  RENDER_STALE_MINUTES: optionalCount,
  VIDEO_AI_MAX_CLIPS: optionalCount,
  RENDER_MOTION_INTERPOLATION: optionalString,
  AI_SUBSCRIPTION_AGENTS: optionalString,
  // Sidecars
  MOTION_RENDERER_URL: sidecarUrl,
  MOTION_RENDERER_TOKEN: optionalString,
  MOTION_RENDER_CONCURRENCY: optionalCount,
  MANIM_RENDERER_URL: sidecarUrl,
  MANIM_RENDERER_TOKEN: optionalString,
  MANIM_RENDER_CONCURRENCY: optionalCount,
  VOICE_CLONE_URL: sidecarUrl,
  VOICE_CLONE_TOKEN: optionalString,
  MATTE_URL: sidecarUrl,
  MATTE_TOKEN: optionalString,
  GPU_WORKER_URL: sidecarUrl,
  GPU_WORKER_TOKEN: optionalString,
  GPU_VIDEO_MODEL: optionalString,
  GPU_AVATAR_MODEL: optionalString,
  GPU_RENDER_CONCURRENCY: optionalCount,
  GPU_DAILY_CLIPS_PER_USER: optionalCount,
});

export type KitEnv = z.infer<typeof kitEnvSchema>;

/** Variables públicas que el Kit sincroniza en cada cambio de configuración. */
export const PUBLIC_ENV_KEYS = [
  'KIT_UI_PORT',
  'KIT_BIND_HOST',
  'PUBLIC_URL',
  'FRONTEND_URL',
  'ALLOWED_ORIGINS',
] as const;

/** Claves de secreto que NUNCA se sobrescriben si ya tienen valor. */
export const PROTECTED_SECRET_KEYS = [
  'AI_SECRET_KEY',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'POSTGRES_PASSWORD',
  'SUR_SEED_PASSWORD',
] as const;

/** Valida y normaliza el `.env` leído; falla con un mensaje en español. */
export const parseKitEnv = (record: Record<string, string>): KitEnv => {
  const result = kitEnvSchema.safeParse(record);
  if (!result.success) {
    const fields = z.flattenError(result.error).fieldErrors;
    const summary = Object.entries(fields)
      .map(([key, messages]) => `${key}: ${(messages ?? []).join(', ')}`)
      .join('; ');
    throw new Error(`El .env del Kit es inválido: ${summary}`);
  }
  return result.data;
};
