/** Códigos de salida estandarizados del CLI. */
export const CLI_EXIT_CODES = {
  /** Éxito. */
  OK: 0,
  /** Error de ejecución (Docker, red, disco, respuesta inesperada). */
  EXECUTION: 1,
  /** `doctor` detectó un prerequisito requerido en falta. */
  DOCTOR_FAILED: 2,
  /** Operación cancelada o sin la confirmación `--yes` exigida. */
  CANCELLED: 3,
} as const;

export type KitErrorCode = 'EXECUTION' | 'DOCTOR_FAILED' | 'CANCELLED';

/**
 * Error tipado del Kit. La CLI lo imprime en español y mapea `code` a su
 * código de salida; la API lo convierte en 4xx/5xx con el mensaje legible.
 */
export class KitError extends Error {
  readonly code: KitErrorCode;

  constructor(code: KitErrorCode, message: string) {
    super(message);
    this.name = 'KitError';
    this.code = code;
  }

  get exitCode(): number {
    return CLI_EXIT_CODES[this.code];
  }

  static execution(message: string): KitError {
    return new KitError('EXECUTION', message);
  }

  static doctor(message: string): KitError {
    return new KitError('DOCTOR_FAILED', message);
  }

  static cancelled(message: string): KitError {
    return new KitError('CANCELLED', message);
  }
}

/** Guardia: `true` si el error lanzado es un `KitError` del Kit. */
export const isKitError = (error: unknown): error is KitError =>
  error instanceof KitError;
