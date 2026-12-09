import { Injectable } from '@nestjs/common';
import { ensureKitHome, kitEnvFile } from '../../../common/config/kit-paths';
import {
  readKitEnvRecord,
  writeKitEnvRecord,
} from '../../../common/config/kit-config.store';
import { PROTECTED_SECRET_KEYS } from '../../../common/config/kit-env.schema';
import {
  KIT_PROFILES,
  type KitProfileId,
} from '../../../common/domain/kit-profiles';
import { KitError } from '../../../common/domain/kit-errors';
import {
  generateHexSecret,
  generateSidecarToken,
  generateStrongRootPassword,
} from '../../../common/domain/secret-generator';

export interface InitialRootCredentials {
  readonly email: string;
  readonly password: string;
}

export interface EnsureKitEnvResult {
  readonly created: boolean;
  readonly initialRootCredentials?: InitialRootCredentials;
}

/**
 * Garantiza el `.env` del stack en `<kitHome>/.env`.
 *
 * Primer arranque (no existe): crea el directorio, genera TODOS los secretos
 * con CSPRNG y escribe de forma atómica (0600). Devuelve las credenciales del
 * ROOT para mostrarlas UNA sola vez en CLI/UI.
 *
 * Arranques siguientes: NUNCA sobrescribe secretos (AI_SECRET_KEY, JWT_*,
 * POSTGRES_PASSWORD, SUR_SEED_PASSWORD). Solo sincroniza variables públicas
 * (puertos/URLs) y los pares `*_URL`/`*_TOKEN` de los perfiles activos:
 * - perfil activo  -> `*_URL` interna fija y `*_TOKEN` generado solo si vacío.
 * - perfil apagado -> `*_URL` vacía (el backend del producto lo reporta `off`).
 *
 * Regla crítica del plan: AI_SECRET_KEY jamás se regenera en `update` ni
 * `reset-data`, o las llaves de IA guardadas dejan de poder descifrarse.
 */
@Injectable()
export class EnsureKitEnvUseCase {
  async execute(
    activeProfiles: readonly KitProfileId[],
  ): Promise<EnsureKitEnvResult> {
    await ensureKitHome();
    const existing = await readKitEnvRecord();

    if (!existing) return this.createEnv(activeProfiles);
    return this.syncEnv(existing, activeProfiles);
  }

  private async createEnv(
    activeProfiles: readonly KitProfileId[],
  ): Promise<EnsureKitEnvResult> {
    const uiPort = Number(process.env.KIT_UI_PORT ?? '3080');
    const bindHost = process.env.KIT_BIND_HOST ?? '127.0.0.1';
    const postgresPassword = generateHexSecret(24);
    const jwtSecret = generateHexSecret();
    const jwtRefreshSecret = generateHexSecret();
    const rootPassword = generateStrongRootPassword();
    const email = process.env.KIT_ROOT_EMAIL ?? 'admin@uxideoar.local';

    const env: Record<string, string> = {
      KIT_VERSION: process.env.KIT_VERSION ?? '0.1.0',
      KIT_REGISTRY: 'ghcr.io/uxlelmar-eaac',
      KIT_UI_PORT: String(uiPort),
      KIT_FRONTEND_INTERNAL_PORT:
        process.env.KIT_FRONTEND_INTERNAL_PORT ?? '3082',
      KIT_BIND_HOST: bindHost,
      KIT_API_PORT: process.env.KIT_API_PORT ?? '4080',
      KIT_PANEL_PORT: process.env.KIT_PANEL_PORT ?? '3081',
      APP_NAME: 'Uxideoar',
      APP_SLUG: 'uxideoar-kit',
      PUBLIC_URL: `http://${bindHost}:${uiPort}`,
      FRONTEND_URL: `http://${bindHost}:${uiPort}`,
      ALLOWED_ORIGINS: `http://${bindHost}:${uiPort},http://localhost:${uiPort}`,
      LOCAL_HTTP_MODE: 'true',
      COOKIE_SECURE: 'false',
      KIT_LOCAL_MODE: 'true',
      AUTH_REGISTRATION_ENABLED: 'false',
      LOG_LEVEL: 'info',

      POSTGRES_USER: 'uxideoar',
      POSTGRES_PASSWORD: postgresPassword,
      POSTGRES_DB: 'uxideoar',
      DATABASE_URL: `postgresql://uxideoar:${postgresPassword}@db:5432/uxideoar?schema=public&connect_timeout=10`,
      JWT_SECRET: jwtSecret,
      JWT_REFRESH_SECRET: jwtRefreshSecret,
      JWT_EXPIRATION: '3600s',
      JWT_REFRESH_EXPIRATION: '7d',
      AI_SECRET_KEY: generateHexSecret(48),
      SUR_SEED_EMAIL: email,
      SUR_SEED_PASSWORD: rootPassword,
      SUR_SEED_USERNAME: 'admin',
      SUR_SEED_NAME: 'Administrador',
      RUN_MIGRATIONS: 'true',
      RENDER_WORKER_ENABLED: 'true',
      RENDER_MAX_OPEN_JOBS_PER_USER: '3',
      RENDER_MAX_VIDEO_SECONDS: '600',
      RENDER_RETENTION_DAYS: '30',
      RENDER_STALE_MINUTES: '60',
      VIDEO_AI_MAX_CLIPS: '12',
      RENDER_MOTION_INTERPOLATION: 'mci',
      AI_SUBSCRIPTION_AGENTS: 'all',
    };

    applyProfiles(env, activeProfiles);
    await writeKitEnvRecord(env);
    return {
      created: true,
      initialRootCredentials: { email, password: rootPassword },
    };
  }

  private async syncEnv(
    existing: Record<string, string>,
    activeProfiles: readonly KitProfileId[],
  ): Promise<EnsureKitEnvResult> {
    const uiPort = Number(
      process.env.KIT_UI_PORT ?? existing.KIT_UI_PORT ?? '3080',
    );
    const bindHost =
      process.env.KIT_BIND_HOST ?? existing.KIT_BIND_HOST ?? '127.0.0.1';

    const synced: Record<string, string> = {
      ...existing,
      KIT_UI_PORT: String(uiPort),
      KIT_FRONTEND_INTERNAL_PORT:
        process.env.KIT_FRONTEND_INTERNAL_PORT ??
        existing.KIT_FRONTEND_INTERNAL_PORT ??
        '3082',
      KIT_BIND_HOST: bindHost,
      PUBLIC_URL: `http://${bindHost}:${uiPort}`,
      FRONTEND_URL: `http://${bindHost}:${uiPort}`,
      ALLOWED_ORIGINS: `http://${bindHost}:${uiPort},http://localhost:${uiPort}`,
      LOCAL_HTTP_MODE: existing.LOCAL_HTTP_MODE || 'true',
      COOKIE_SECURE: existing.COOKIE_SECURE || 'false',
      KIT_LOCAL_MODE: existing.KIT_LOCAL_MODE || 'true',
    };

    // Cero secretos nuevos si ya existen; los vacíos de una generación
    // interrumpida sí se rellenan (es su única oportunidad).
    for (const key of PROTECTED_SECRET_KEYS) {
      if (!synced[key]) {
        synced[key] =
          key === 'SUR_SEED_PASSWORD'
            ? generateStrongRootPassword()
            : generateHexSecret(key === 'POSTGRES_PASSWORD' ? 24 : 32);
      }
    }

    applyProfiles(synced, activeProfiles);
    await writeKitEnvRecord(synced);
    return { created: false };
  }
}

/**
 * Escribe los pares de sidecars según los perfiles activos. Un perfil activo
 * con token vacío genera uno (>= 24 chars); uno apagado deja `*_URL` vacía.
 */
export const applyProfiles = (
  env: Record<string, string>,
  activeProfiles: readonly KitProfileId[],
): void => {
  const active = new Set<KitProfileId>(activeProfiles);
  for (const profile of Object.values(KIT_PROFILES)) {
    if (!profile.envUrlVar || !profile.envTokenVar || !profile.internalUrl)
      continue;
    if (active.has(profile.id)) {
      env[profile.envUrlVar] = profile.internalUrl;
      if (!env[profile.envTokenVar])
        env[profile.envTokenVar] = generateSidecarToken();
    } else {
      env[profile.envUrlVar] = '';
    }
  }
};

/** Error de dominio para lecturas de .env inexistentes cuando son obligatorias. */
export const kitEnvMissingError = (): KitError =>
  KitError.execution(
    `El .env del Kit no existe todavía (${kitEnvFile()}). Ejecuta el inicio del stack para generarlo.`,
  );
