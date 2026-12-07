import { statfs } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { kitHome } from '../config/kit-paths';

/**
 * Espacio libre en disco del directorio de datos del Kit (respaldos y logs).
 * `statfs` no requiere permisos especiales y funciona en Win/macOS/Linux.
 * Si el directorio aún no existe (primer arranque), mide su padre: el espacio
 * es el mismo filesystem y evita un falso «no se pudo medir» en doctor.
 */
export const freeDiskBytes = async (
  dir: string = kitHome(),
): Promise<number> => {
  try {
    const stats = await statfs(dir);
    return Number(stats.bsize) * Number(stats.bavail);
  } catch {
    const parent = path.dirname(dir) || os.homedir();
    try {
      const stats = await statfs(parent);
      return Number(stats.bsize) * Number(stats.bavail);
    } catch {
      return -1;
    }
  }
};
