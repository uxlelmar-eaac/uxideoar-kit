import { Inject, Injectable } from '@nestjs/common';
import { rm } from 'node:fs/promises';
import { kitHome } from '../../../common/config/kit-paths';
import { KitError } from '../../../common/domain/kit-errors';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { acquireOperationLock } from '../../../common/infrastructure/process-lock.adapter';
import { ShortcutsService } from '../../shortcuts/application/shortcuts.service';

/**
 * Desinstalación, en tres niveles:
 * - Siempre: `docker compose down --remove-orphans` (contenedores y red fuera).
 * - `purgeData`: `down -v` (borra volúmenes `uxideoar-kit-*`) + borra
 *   `<kitHome>` completo (`.env`, respaldos, logs, config).
 * - `purgeImages`: `down --rmi all` (borra imágenes locales del Kit).
 */
@Injectable()
export class UninstallUseCase {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  async execute(options: {
    purgeData: boolean;
    purgeImages: boolean;
  }): Promise<{
    uninstalledAt: string;
    purgedData: boolean;
    purgedImages: boolean;
  }> {
    const lock = await acquireOperationLock('uninstall');
    try {
      if (options.purgeImages) {
        const downRmi = await this.docker.compose(
          ['down', '--rmi', 'all', '--remove-orphans'],
          {
            timeoutMs: 300_000,
          },
        );
        if (downRmi.code !== 0) {
          throw KitError.execution(
            `No se pudieron eliminar contenedores/imágenes: ${tail(downRmi.stderr)}`,
          );
        }
      } else if (options.purgeData) {
        const downVolumes = await this.docker.compose(
          ['down', '-v', '--remove-orphans'],
          {
            timeoutMs: 300_000,
          },
        );
        if (downVolumes.code !== 0) {
          throw KitError.execution(
            `No se pudieron eliminar contenedores/volúmenes: ${tail(downVolumes.stderr)}`,
          );
        }
      } else {
        const down = await this.docker.compose(['down', '--remove-orphans'], {
          timeoutMs: 300_000,
        });
        if (down.code !== 0) {
          throw KitError.execution(
            `No se pudieron detener y eliminar los contenedores: ${tail(down.stderr)}`,
          );
        }
      }

      await new ShortcutsService().removeAll().catch(() => undefined);

      if (options.purgeData) {
        await rm(kitHome(), { recursive: true, force: true });
      }

      return {
        uninstalledAt: new Date().toISOString(),
        purgedData: options.purgeData,
        purgedImages: options.purgeImages,
      };
    } finally {
      await lock.release();
    }
  }
}

const tail = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-2)
    .join(' · ')
    .slice(0, 300);
