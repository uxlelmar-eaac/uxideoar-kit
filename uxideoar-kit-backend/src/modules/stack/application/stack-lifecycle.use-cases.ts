import { Inject, Injectable, Optional } from '@nestjs/common';
import { readKitConfig } from '../../../common/config/kit-config.store';
import type { KitProfileId } from '../../../common/domain/kit-profiles';
import { sanitizeActiveProfiles } from '../../../common/domain/kit-profiles';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { KitError } from '../../../common/domain/kit-errors';
import { acquireOperationLock } from '../../../common/infrastructure/process-lock.adapter';
import { composeLocalFile } from '../../../common/config/kit-paths';
import { CloudSyncService } from '../../cloud-sync/application/cloud-sync.service';
import { EnsureKitEnvUseCase } from '../../config/application/ensure-kit-env.use-case';
import {
  StackStatusReader,
  type ComposeContainerRow,
} from '../infrastructure/stack-status.reader';
import type { StackActionDto, StackStatusDto } from '../contracts/stack.dto';

/**
 * Ciclo de vida del stack: start, stop, restart, status, update. Todas las
 * operaciones toman el lock (`~/.uxideoar-kit/.operation.lock`) para que no
 * haya dos a la vez.
 */

const START_TIMEOUT_MS = 180_000;
const POLL_INTERVAL_MS = 3000;
const CORE_SERVICES = ['db', 'backend', 'frontend'] as const;

@Injectable()
export class StackLifecycleUseCases {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
    private readonly ensureKitEnv: EnsureKitEnvUseCase,
    private readonly statusReader: StackStatusReader,
    @Optional() private readonly cloudSync?: CloudSyncService,
  ) {}

  async start(patch?: {
    profiles?: string[];
    localBuild?: boolean;
  }): Promise<StackActionDto> {
    const lock = await acquireOperationLock('start');
    try {
      const config = await readKitConfig();
      let profiles = sanitizeActiveProfiles(
        patch?.profiles ?? config.activeProfiles,
      );

      // En modo cloud-agent el motor local exige sesión activa y válida en la web.
      if (config.kitMode === 'cloud-agent' && this.cloudSync) {
        const session = await this.cloudSync.verifySession().catch(err => {
          throw KitError.execution(
            err instanceof Error
              ? err.message
              : 'Debes vincular tu cuenta de Uxideoar en la web antes de iniciar el motor local.',
          );
        });
        if (!session.active) {
          throw KitError.execution(
            session.reason === 'UPDATE_REQUIRED'
              ? `Actualización obligatoria: tu Kit debe ser >= v${session.minKitVersion}. Ejecuta «uxideoar-kit update».`
              : `Tu sesión en la web no está activa (${session.reason ?? 'INACTIVE'}).`,
          );
        }
        const allowed = new Set(session.entitlements.allowedProfiles);
        profiles = profiles.filter(p => allowed.has(p));
      }
      const envResult = await this.ensureKitEnv.execute(profiles);

      const args = this.composeUpArgs(
        profiles,
        patch?.localBuild ?? config.localBuild,
      );
      const up = await this.docker.compose(args, { timeoutMs: 600_000 });
      if (up.code !== 0) {
        throw KitError.execution(
          `Docker no pudo levantar el stack: ${tailOf(up.stderr) || tailOf(up.stdout)}`,
        );
      }
      await this.waitUntilHealthy();

      const uiPort = config.uiPort;
      const bindHost = config.bindHost || '127.0.0.1';
      return {
        uiUrl: `http://${bindHost}:${uiPort}`,
        timestamp: new Date().toISOString(),
        ...(envResult.created && envResult.initialRootCredentials
          ? { initialRootCredentials: envResult.initialRootCredentials }
          : {}),
      };
    } finally {
      await lock.release();
    }
  }

  async stop(): Promise<StackActionDto> {
    const lock = await acquireOperationLock('stop');
    try {
      const result = await this.docker.compose(['stop'], {
        timeoutMs: 180_000,
      });
      if (result.code !== 0) {
        throw KitError.execution(
          `Docker no pudo detener el stack: ${tailOf(result.stderr)}`,
        );
      }
      return { timestamp: new Date().toISOString() };
    } finally {
      await lock.release();
    }
  }

  async restart(): Promise<StackActionDto> {
    await this.stop();
    return this.start();
  }

  async update(): Promise<StackActionDto> {
    const lock = await acquireOperationLock('update');
    try {
      const config = await readKitConfig();
      const profiles = sanitizeActiveProfiles(config.activeProfiles);
      const pull = await this.docker.compose(
        [...profileFlags(profiles), 'pull'],
        { timeoutMs: 600_000 },
      );
      if (pull.code !== 0) {
        throw KitError.execution(
          `No se pudieron descargar las imágenes: ${tailOf(pull.stderr)}`,
        );
      }
      const up = await this.docker.compose(
        this.composeUpArgs(profiles, config.localBuild),
        { timeoutMs: 600_000 },
      );
      if (up.code !== 0) {
        throw KitError.execution(
          `No se pudo aplicar la actualización: ${tailOf(up.stderr)}`,
        );
      }
      return { timestamp: new Date().toISOString(), pulledImages: [] };
    } finally {
      await lock.release();
    }
  }

  async status(): Promise<StackStatusDto> {
    const config = await readKitConfig();
    const { containers, running } = await this.statusReader.readComposeStatus();
    const internalPort = Number(
      process.env.KIT_FRONTEND_INTERNAL_PORT ?? '3082',
    );
    const healthPort =
      Number.isInteger(internalPort) && internalPort > 0
        ? internalPort
        : config.uiPort;
    return {
      running,
      uiUrl: `http://${config.bindHost}:${config.uiPort}`,
      containers: containers.map(pickSummary),
      backendHealth: running
        ? await this.statusReader.readProductBackendHealth(healthPort)
        : null,
      activeProfiles: config.activeProfiles,
      version: config.version,
    };
  }

  /** `up -d` con perfiles y, en modo local, override + build. */
  private composeUpArgs(
    profiles: readonly KitProfileId[],
    localBuild: boolean,
  ): string[] {
    const localFile = localBuild ? composeLocalFile() : null;
    if (localBuild && !localFile) {
      throw KitError.execution(
        'Modo local-build activo pero no se encontró compose.kit.local.yml. La construcción local usa product-backend/ y product-frontend/ dentro del Kit.',
      );
    }
    // `--build` es flag de `compose up`, no del binario: va al final.
    const args = [
      ...(localFile ? ['-f', localFile] : []),
      ...profileFlags(profiles),
      'up',
      '-d',
      ...(localFile ? ['--build'] : []),
    ];
    return args;
  }

  /** Espera a que db, backend y frontend estén `healthy` (timeout 180 s). */
  private async waitUntilHealthy(): Promise<void> {
    const deadline = Date.now() + START_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const { containers } = await this.statusReader.readComposeStatus();
      if (coreHealthy(containers)) return;
      await new Promise(resolve => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw KitError.execution(
      'El stack no terminó de arrancar en 180 s. Revisa Registros (logs) en el panel para ver el error.',
    );
  }
}

const profileFlags = (profiles: readonly KitProfileId[]): string[] =>
  profiles.flatMap(profile => ['--profile', profile]);

const coreHealthy = (containers: readonly ComposeContainerRow[]): boolean =>
  CORE_SERVICES.every(service =>
    containers.some(
      row =>
        row.Name.includes(`uxideoar-kit-${service}`) &&
        (row.Health === 'healthy' || (!row.Health && row.State === 'running')),
    ),
  );

const pickSummary = (row: ComposeContainerRow) => ({
  name: row.Name,
  state: row.State,
  ...(row.Health ? { health: row.Health } : {}),
});

const tailOf = (text: string): string =>
  text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(-3)
    .join(' · ')
    .slice(0, 300);
