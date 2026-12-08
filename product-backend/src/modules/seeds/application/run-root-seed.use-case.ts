import { Injectable } from '@nestjs/common';
import {
  DEFAULT_ROOT_SEED_NAME,
  isStrongRootSeedPassword,
  isValidRootSeedEmail,
  readRootSeedEnv,
} from '../domain/root-seed.rules';
import { RootSeedRepository } from '../infrastructure/root-seed.repository';

/**
 * Caso de uso del seed obligatorio del usuario ROOT.
 *
 * Variables de entorno (prefijo vigente `SUR_SEED_*`; se acepta `SUR_*` como
 * fallback deprecado):
 *   - SUR_SEED_EMAIL     (obligatoria)
 *   - SUR_SEED_PASSWORD  (obligatoria, contraseña fuerte)
 *   - SUR_SEED_USERNAME  (opcional)
 *   - SUR_SEED_NAME      (opcional, default neutro)
 */
@Injectable()
export class RunRootSeedUseCase {
  constructor(private readonly repository: RootSeedRepository) {}

  async execute(): Promise<void> {
    const username = readRootSeedEnv('USERNAME');
    const email = readRootSeedEnv('EMAIL');
    const password = readRootSeedEnv('PASSWORD');
    const name = readRootSeedEnv('NAME') ?? DEFAULT_ROOT_SEED_NAME;

    if (!password) {
      throw new Error(
        '[SEED] Debes definir la variable de entorno SUR_SEED_PASSWORD para el seed seguro.',
      );
    }
    if (!isStrongRootSeedPassword(password)) {
      throw new Error(
        '[SEED] La contraseña definida en SUR_SEED_PASSWORD no es lo suficientemente fuerte. Debe tener al menos 8 caracteres, mayúsculas, minúsculas, números y símbolos.',
      );
    }
    if (!email || !isValidRootSeedEmail(email)) {
      throw new Error(
        '[SEED] Debes definir un email válido en SUR_SEED_EMAIL.',
      );
    }

    await this.repository.runIdempotentRootUserSeed({
      username,
      email,
      plainPassword: password,
      name,
    });
  }
}
