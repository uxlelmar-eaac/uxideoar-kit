import { Injectable } from '@nestjs/common';
import { kitHome } from '../../../common/config/kit-paths';
import {
  DEFAULT_KIT_CONFIG,
  kitEnvExists,
  readKitConfig,
  writeKitConfig,
  type KitConfig,
} from '../../../common/config/kit-config.store';
import {
  KIT_PROFILE_IDS,
  sanitizeActiveProfiles,
  type KitProfileId,
} from '../../../common/domain/kit-profiles';
import { KitError } from '../../../common/domain/kit-errors';
import { isPortFree } from '../../../common/infrastructure/port-probe.adapter';
import { EnsureKitEnvUseCase } from './ensure-kit-env.use-case';
import type { ConfigDto } from '../contracts/config.dto';

/** Lectura sin secretos: la API jamás devuelve contraseñas ni tokens. */
@Injectable()
export class ReadConfigUseCase {
  async execute(): Promise<ConfigDto> {
    const config = await readKitConfig();
    return {
      kitHome: kitHome(),
      uiPort: config.uiPort,
      bindHost: config.bindHost,
      activeProfiles: config.activeProfiles,
      localBuild: config.localBuild,
      initialized: await kitEnvExists(),
      version: config.version,
    };
  }
}

/**
 * Cambios de configuración (PATCH /config): valida puertos y perfiles, guarda
 * `kit.config.json` y sincroniza el `.env` vía `EnsureKitEnvUseCase`. Si el
 * puerto de UI elegido está ocupado por otro proceso, rechaza el cambio.
 */
@Injectable()
export class UpdateConfigUseCase {
  constructor(private readonly ensureKitEnv: EnsureKitEnvUseCase) {}

  async execute(patch: {
    uiPort?: number;
    bindHost?: string;
    activeProfiles?: string[];
    localBuild?: boolean;
  }): Promise<ConfigDto> {
    const current = await readKitConfig();
    const next: KitConfig = { ...current };

    if (patch.uiPort !== undefined) {
      if (patch.uiPort !== current.uiPort) {
        const free = await isPortFree(patch.uiPort);
        if (!free) {
          throw KitError.execution(
            `El puerto ${patch.uiPort} ya está ocupado. Elige otro (1024-65535).`,
          );
        }
      }
      next.uiPort = patch.uiPort;
    }

    if (patch.bindHost !== undefined) {
      if (patch.bindHost !== '127.0.0.1' && patch.bindHost !== '0.0.0.0') {
        throw KitError.execution(
          'bindHost solo admite 127.0.0.1 (loopback, seguro) o 0.0.0.0 (red local, con advertencia).',
        );
      }
      next.bindHost = patch.bindHost;
    }

    if (patch.activeProfiles !== undefined) {
      const sanitized = sanitizeActiveProfiles(patch.activeProfiles);
      for (const raw of patch.activeProfiles) {
        if (!(KIT_PROFILE_IDS as readonly string[]).includes(raw)) {
          throw KitError.execution(`Perfil desconocido: «${raw}».`);
        }
      }
      next.activeProfiles = sanitized;
    }

    if (patch.localBuild !== undefined) next.localBuild = patch.localBuild;

    await writeKitConfig(next);
    await this.ensureKitEnv.execute(next.activeProfiles as KitProfileId[]);

    return {
      kitHome: kitHome(),
      uiPort: next.uiPort,
      bindHost: next.bindHost,
      activeProfiles: next.activeProfiles,
      localBuild: next.localBuild,
      initialized: await kitEnvExists(),
      version: next.version,
    };
  }
}

/** Defaults expuestos para la CLI (evita importar el store desde cli.ts). */
export const defaultKitConfig = (): KitConfig => ({ ...DEFAULT_KIT_CONFIG });
