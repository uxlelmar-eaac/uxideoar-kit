/**
 * Puerto de ejecución de Docker. Todo el Kit habla con Docker a través de esta
 * interfaz para poder probar los casos de uso con un fake in-memory (sin Docker
 * ni red reales).
 */

/** Token de DI: las interfaces no existen en runtime, el symbol sí. */
export const DOCKER_CLI_PORT = Symbol('DOCKER_CLI_PORT');

export interface DockerRunOptions {
  /** Variables extra para el subproceso (sin heredar `process.env` completo). */
  readonly extraEnv?: Readonly<Record<string, string>>;
  /** Callback por línea de stdout (streaming de logs). */
  readonly onStdoutLine?: (line: string) => void;
  /** Callback por línea de stderr. */
  readonly onStderrLine?: (line: string) => void;
  /** Aborta el subproceso (cierre de cliente SSE, timeout, apagado). */
  readonly signal?: AbortSignal;
  /** Directorio de trabajo (para `--project-directory` ya va en args). */
  readonly cwd?: string;
  /** Mata el subproceso con SIGTERM si supera este tiempo (ms). */
  readonly timeoutMs?: number;
  /** Buffer que se escribe en el stdin del subproceso (pg_restore por stdin). */
  readonly stdin?: Buffer;
}

export interface DockerRunResult {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
  /** stdout crudo (buffers sin decodificar): dumps binarios de pg_dump. */
  readonly stdoutBytes: Buffer;
}

export interface DockerCliPort {
  /** ¿Responde el binario `docker`? (`docker --version`, código 0). */
  available(): Promise<boolean>;

  /** `docker <args...>` con `shell: false` (nunca interpola strings). */
  run(
    args: readonly string[],
    options?: DockerRunOptions,
  ): Promise<DockerRunResult>;

  /** `docker compose <args...>` contra el compose del Kit. */
  compose(
    args: readonly string[],
    options?: DockerRunOptions,
  ): Promise<DockerRunResult>;

  /** `docker compose logs -f ...` que vive hasta abortar; para SSE. */
  composeFollow(
    args: readonly string[],
    options: DockerRunOptions,
  ): Promise<{ stop(): void; done: Promise<DockerRunResult> }>;
}
