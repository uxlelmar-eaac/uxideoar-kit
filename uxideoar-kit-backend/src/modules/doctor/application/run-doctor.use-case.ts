import { Inject, Injectable } from '@nestjs/common';
import { cpus, totalmem } from 'node:os';
import {
  readKitConfig,
  readKitEnvRecord,
} from '../../../common/config/kit-config.store';
import { parseKitEnv } from '../../../common/config/kit-env.schema';
import { kitEnvFile, kitHome } from '../../../common/config/kit-paths';
import {
  DOCKER_CLI_PORT,
  type DockerCliPort,
} from '../../../common/infrastructure/docker-cli.port';
import { freeDiskBytes } from '../../../common/infrastructure/disk-probe.adapter';
import { isPortFree } from '../../../common/infrastructure/port-probe.adapter';
import type {
  DoctorCheckDto,
  DoctorReportDto,
  HardwareProfileDto,
} from '../contracts/doctor.dto';
import {
  doctorCheck,
  evaluateComposeVersion,
  evaluateDiskSpace,
  evaluateHardwareTier,
  evaluateHostArch,
  isDoctorReady,
} from '../domain/doctor-rules';

/**
 * Caso de uso `GET /doctor`: reúne los hechos del equipo (Docker, puertos,
 * disco, `.env`, GPU) y los evalúa con las reglas puras. `ready` es `true`
 * solo si ningún check `required` está en `error`.
 */
@Injectable()
export class RunDoctorUseCase {
  constructor(
    @Inject(DOCKER_CLI_PORT) private readonly docker: DockerCliPort,
  ) {}

  async execute(): Promise<DoctorReportDto> {
    const checks = await this.collectChecks();
    const hardware = await this.probeHardware(checks);
    return {
      ready: isDoctorReady(checks),
      checks,
      hardware,
      checkedAt: new Date().toISOString(),
    };
  }

  private async probeHardware(
    checks: readonly DoctorCheckDto[],
  ): Promise<HardwareProfileDto> {
    const freeBytes = await freeDiskBytes(kitHome()).catch(() => -1);
    const diskFreeGb = freeBytes > 0 ? freeBytes / 1024 ** 3 : 0;
    const gpuCheck = checks.find(c => c.id === 'gpu_nvidia');
    const hasNvidiaGpu =
      gpuCheck?.status === 'ok' ||
      (process.platform === 'linux' &&
        (gpuCheck?.detail ?? '').toLowerCase().includes('disponible'));

    return evaluateHardwareTier({
      cpuCores: cpus().length,
      ramGb: totalmem() / 1024 ** 3,
      diskFreeGb,
      arch: process.arch,
      platform: process.platform,
      hasNvidiaGpu,
    });
  }

  private async collectChecks(): Promise<DoctorCheckDto[]> {
    const config = await readKitConfig();
    const checks: DoctorCheckDto[] = [];

    // 1-3: Docker CLI, daemon y compose.
    const version = await this.docker.run(['--version'], { timeoutMs: 10_000 });
    if (version.code !== 0) {
      checks.push(
        doctorCheck(
          DOCKER_CLI_FACT,
          'error',
          'El comando `docker` no responde.',
          'Instala Docker Desktop (Windows/macOS) o Docker Engine (Linux): https://docs.docker.com/get-docker/',
        ),
      );
      return checks;
    }
    checks.push(
      doctorCheck(
        DOCKER_CLI_FACT,
        'ok',
        version.stdout.trim() || 'Docker CLI disponible.',
      ),
    );

    // Versión del servidor si la plantilla existe (Docker real); si el runtime
    // no soporta `{{.ServerVersion}}` (p. ej. el shim de podman), cae a un
    // `docker info` plano para no dar por muerto un demonio vivo.
    const info = await this.docker.run(
      ['info', '--format', '{{.ServerVersion}}'],
      {
        timeoutMs: 20_000,
      },
    );
    if (info.code !== 0) {
      const plain = await this.docker.run(['info'], { timeoutMs: 20_000 });
      if (plain.code !== 0) {
        checks.push(
          doctorCheck(
            DOCKER_DAEMON_FACT,
            'error',
            'El demonio de Docker no responde.',
            process.platform === 'win32' || process.platform === 'darwin'
              ? 'Abre Docker Desktop y espera a que quede en verde.'
              : 'Inicia el servicio: `sudo systemctl start docker`.',
          ),
        );
        // Sin demonio no tiene sentido seguir: los demás checks fallarían.
        return checks;
      }
      checks.push(doctorCheck(DOCKER_DAEMON_FACT, 'ok', 'Demonio activo.'));
    } else {
      checks.push(
        doctorCheck(
          DOCKER_DAEMON_FACT,
          'ok',
          `Demonio activo (versión del servidor ${info.stdout.trim()}).`,
        ),
      );
    }

    const compose = await this.docker.run(['compose', 'version', '--short'], {
      timeoutMs: 10_000,
    });
    if (compose.code !== 0) {
      checks.push(
        doctorCheck(
          DOCKER_COMPOSE_FACT,
          'error',
          'El plugin `docker compose` no está disponible.',
          'Actualiza Docker Desktop o instala el plugin compose >= 2.20.',
        ),
      );
    } else {
      const evaluation = evaluateComposeVersion(compose.stdout);
      checks.push(
        doctorCheck(
          DOCKER_COMPOSE_FACT,
          evaluation.status,
          evaluation.detail,
          evaluation.remediation,
        ),
      );
    }

    // 4: arquitectura del host.
    checks.push(
      doctorCheck(
        HOST_ARCH_FACT,
        evaluateHostArch(process.arch, process.platform).status,
        evaluateHostArch(process.arch, process.platform).detail,
      ),
    );

    // 5: puerto de la UI libre (o ocupado por el propio contenedor del Kit).
    const uiPort = config.uiPort;
    const free = await isPortFree(uiPort);
    checks.push(
      doctorCheck(
        UI_PORT_FACT(uiPort),
        free ? 'ok' : 'warning',
        free
          ? `El puerto ${uiPort} está libre para la UI del producto.`
          : `El puerto ${uiPort} está ocupado. Si es el stack del Kit (contenedor uxideoar-kit-frontend), está bien; si no, cambia KIT_UI_PORT en Configuración.`,
        free
          ? undefined
          : 'Cambia el puerto de la UI en Configuración o detén el proceso que lo ocupa.',
      ),
    );

    // 6: espacio en disco.
    const disk = evaluateDiskSpace(await freeDiskBytes());
    checks.push(
      doctorCheck(DISK_FACT, disk.status, disk.detail, disk.remediation),
    );

    // 7: `.env` del Kit.
    checks.push(await this.envFileCheck());

    // 8: GPU NVIDIA (solo crítico con el perfil `gpu` activo).
    checks.push(await this.gpuCheck(config.activeProfiles.includes('gpu')));

    return checks;
  }

  private async envFileCheck(): Promise<DoctorCheckDto> {
    const record = await readKitEnvRecord();
    if (!record) {
      return doctorCheck(
        ENV_FACT(kitEnvFile()),
        'warning',
        `Todavía no existe ${kitEnvFile()}. Se generará automáticamente (con secretos fuertes) al iniciar el stack.`,
      );
    }
    try {
      parseKitEnv(record);
      return doctorCheck(
        ENV_FACT(kitEnvFile()),
        'ok',
        'El .env existe y pasa la validación del Kit.',
      );
    } catch (error) {
      return doctorCheck(
        ENV_FACT(kitEnvFile()),
        'error',
        error instanceof Error ? error.message : 'El .env es inválido.',
        'Corrige las variables indicadas o borra el archivo para que el Kit lo regenere.',
      );
    }
  }

  private async gpuCheck(profileActive: boolean): Promise<DoctorCheckDto> {
    if (process.platform !== 'linux') {
      return doctorCheck(
        GPU_FACT,
        profileActive ? 'error' : 'off',
        profileActive
          ? 'El perfil GPU requiere Linux con NVIDIA; en este sistema no está disponible.'
          : 'Perfil GPU desactivado (requiere Linux + NVIDIA).',
      );
    }
    const nvidia = await this.docker.run(
      ['info', '--format', '{{.Runtimes}}'],
      {
        timeoutMs: 15_000,
      },
    );
    const hasNvidiaRuntime = nvidia.stdout.includes('nvidia');
    if (profileActive && !hasNvidiaRuntime) {
      return doctorCheck(
        GPU_FACT,
        'error',
        'El perfil GPU está activo pero el runtime `nvidia` no está en Docker.',
        'Instala NVIDIA Container Toolkit: https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/',
      );
    }
    return doctorCheck(
      GPU_FACT,
      profileActive ? (hasNvidiaRuntime ? 'ok' : 'error') : 'off',
      profileActive && hasNvidiaRuntime
        ? 'Runtime NVIDIA disponible para el perfil GPU.'
        : 'Perfil GPU desactivado (requiere Linux + NVIDIA).',
    );
  }
}

const DOCKER_CLI_FACT = {
  id: 'docker_cli',
  label: 'Docker CLI',
  required: true,
};
const DOCKER_DAEMON_FACT = {
  id: 'docker_daemon',
  label: 'Demonio de Docker',
  required: true,
};
const DOCKER_COMPOSE_FACT = {
  id: 'docker_compose',
  label: 'Compose v2',
  required: true,
};
const HOST_ARCH_FACT = {
  id: 'host_arch',
  label: 'Arquitectura del equipo',
  required: false,
};
const UI_PORT_FACT = (port: number) => ({
  id: 'ui_port',
  label: `Puerto de la UI (${port})`,
  required: false,
});
const DISK_FACT = {
  id: 'disk_space',
  label: 'Espacio en disco',
  required: true,
};
const ENV_FACT = (file: string) => ({
  id: 'env_file',
  label: 'Entorno del Kit (.env)',
  required: true,
  file,
});
const GPU_FACT = {
  id: 'gpu_nvidia',
  label: 'GPU NVIDIA (perfil gpu)',
  required: false,
};
