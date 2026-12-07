import type {
  DoctorCheckDto,
  DoctorCheckStatus,
} from '../contracts/doctor.dto';

/**
 * Reglas puras de `doctor` (sin I/O, 100% testeables). Cada regla recibe un
 * dato ya recogido y decide `status` + `detail` + `remediation`.
 */

export interface DoctorFactInput {
  readonly id: string;
  readonly label: string;
  readonly required: boolean;
}

export const doctorCheck = (
  fact: DoctorFactInput,
  status: DoctorCheckStatus,
  detail: string,
  remediation?: string,
): DoctorCheckDto => ({
  id: fact.id,
  label: fact.label,
  required: fact.required,
  status,
  detail,
  ...(remediation ? { remediation } : {}),
});

/** Umbral de espacio en disco: >= 10 GB ok, 4-10 GB warning, < 4 GB error. */
export const OK_DISK_BYTES = 10 * 1024 ** 3;
export const WARN_DISK_BYTES = 4 * 1024 ** 3;

export const evaluateDiskSpace = (
  freeBytes: number,
): { status: DoctorCheckStatus; detail: string; remediation?: string } => {
  if (freeBytes < 0) {
    return {
      status: 'warning',
      detail: 'No se pudo medir el espacio libre del directorio de datos.',
    };
  }
  const gb = freeBytes / 1024 ** 3;
  const detail = `${gb.toFixed(1)} GB libres en el directorio de datos del Kit.`;
  if (freeBytes >= OK_DISK_BYTES) return { status: 'ok', detail };
  if (freeBytes >= WARN_DISK_BYTES) {
    return {
      status: 'warning',
      detail,
      remediation:
        'Los renders y los respaldos consumen espacio rápido: libera disco antes de renderizar videos largos.',
    };
  }
  return {
    status: 'error',
    detail,
    remediation:
      'El Kit necesita al menos 4 GB libres para arrancar y 10 GB recomendados (imágenes Docker + renders).',
  };
};

/** Compose v2 >= 2.20.0. El formato de `--short` es `v2.39.2` o `2.39.2`. */
export const MIN_COMPOSE_VERSION = [2, 20, 0] as const;

export const parseComposeVersion = (
  output: string,
): [number, number, number] | null => {
  const match = output.trim().match(/(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
};

export const evaluateComposeVersion = (
  output: string,
): { status: DoctorCheckStatus; detail: string; remediation?: string } => {
  const version = parseComposeVersion(output);
  if (!version) {
    return {
      status: 'error',
      detail: `No se pudo interpretar la versión de Compose («${output.trim().slice(0, 60)}»).`,
      remediation:
        'Actualiza Docker Desktop o instala el plugin docker-compose >= 2.20.',
    };
  }
  const [minMajor, minMinor, minPatch] = MIN_COMPOSE_VERSION;
  const isSupported =
    version[0] > minMajor ||
    (version[0] === minMajor && version[1] > minMinor) ||
    (version[0] === minMajor &&
      version[1] === minMinor &&
      version[2] >= minPatch);
  if (isSupported) {
    return { status: 'ok', detail: `Compose v${version.join('.')} detectado.` };
  }
  return {
    status: 'error',
    detail: `Compose v${version.join('.')} es anterior a la mínima soportada (2.20.0).`,
    remediation: 'Actualiza Docker Desktop o `docker compose upgrade`.',
  };
};

/**
 * Compatibilidad de arquitectura: informa lo que cada perfil puede hacer en
 * este equipo (nunca bloquea el núcleo, que es multi-arch).
 */
export const evaluateHostArch = (
  arch: string,
  platform: string,
): { status: DoctorCheckStatus; detail: string } => {
  if (arch === 'arm64') {
    const extra =
      platform === 'darwin'
        ? ' Los perfiles motion y gpu correrían emulados/bloqueados; el núcleo funciona nativo.'
        : ' El perfil motion correría emulado (más lento) y gpu no está disponible.';
    return {
      status: 'ok',
      detail: `Arquitectura ${arch} soportada nativamente por el núcleo (db, backend, frontend, voz, manim, avatares).${extra}`,
    };
  }
  if (arch === 'x64') {
    return {
      status: 'ok',
      detail: `Arquitectura ${arch} soportada por todos los perfiles del Kit.`,
    };
  }
  return {
    status: 'warning',
    detail: `Arquitectura «${arch}» no probada; el núcleo debería funcionar pero sin garantías.`,
  };
};

export const isDoctorReady = (checks: readonly DoctorCheckDto[]): boolean =>
  checks.every(check => !(check.required && check.status === 'error'));
