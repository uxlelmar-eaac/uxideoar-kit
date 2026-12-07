import { constants as fsConstants } from 'node:fs';
import { access, open, rename, stat, unlink } from 'node:fs/promises';
import { ensureKitHome, kitLockFile } from '../config/kit-paths';
import { KitError } from '../domain/kit-errors';

/**
 * Lock exclusivo por operación (`~/.uxideoar-kit/.operation.lock`). Evita dos
 * `start`/`backup`/`reset` simultáneos. Si el lock tiene más de 10 minutos se
 * asume huérfano (corte de luz) y se recupera.
 */

const STALE_LOCK_MS = 10 * 60 * 1000;

export interface OperationLock {
  release(): Promise<void>;
}

/** Adquiere el lock o lanza `KitError` con un mensaje claro. */
export const acquireOperationLock = async (
  operation: string,
): Promise<OperationLock> => {
  // El lock puede ser lo primero que el Kit escribe en un equipo limpio.
  await ensureKitHome();
  const target = kitLockFile();
  const ageMs = await lockAgeMs(target);
  if (ageMs !== null) {
    if (ageMs > STALE_LOCK_MS) {
      await unlink(target).catch(() => undefined);
    } else {
      throw KitError.execution(
        `Ya hay una operación del Kit en curso (lock de hace ${Math.round(
          ageMs / 1000,
        )} s). Espera a que termine o borra ${target} si estás seguro de que quedó huérfano.`,
      );
    }
  }
  try {
    const handle = await open(target, 'wx', 0o600);
    await handle.writeFile(
      `${JSON.stringify({ operation, at: new Date().toISOString() })}\n`,
      'utf8',
    );
    await handle.close();
  } catch {
    throw KitError.execution(
      'Otra operación del Kit acaba de empezar. Reintenta en unos segundos.',
    );
  }
  return {
    release: async () => {
      await unlink(target).catch(() => undefined);
    },
  };
};

const lockAgeMs = async (target: string): Promise<number | null> => {
  try {
    await access(target, fsConstants.F_OK);
    const info = await stat(target);
    return Date.now() - info.mtimeMs;
  } catch {
    return null;
  }
};

/** Renombra con reemplazo (para restaurar respaldos atómicamente si hiciera falta). */
export const atomicRename = async (from: string, to: string): Promise<void> => {
  await rename(from, to);
};
