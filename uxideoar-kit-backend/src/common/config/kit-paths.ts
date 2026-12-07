import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * Rutas del Kit en el host. Linux/macOS: `~/.uxideoar-kit`. Windows:
 * `%APPDATA%\UxideoarKit`. La variable de override `UXIDEOAR_KIT_HOME` existe
 * para pruebas y CI; jamás se usa en una instalación real.
 */
export const kitHome = (): string => {
  const override = process.env.UXIDEOAR_KIT_HOME?.trim();
  if (override) return path.resolve(override);
  if (process.platform === 'win32') {
    const appData =
      process.env.APPDATA ?? path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'UxideoarKit');
  }
  return path.join(os.homedir(), '.uxideoar-kit');
};

export const kitEnvFile = (): string => path.join(kitHome(), '.env');
export const kitConfigFile = (): string =>
  path.join(kitHome(), 'kit.config.json');
export const kitBackupsDir = (): string => path.join(kitHome(), 'backups');
export const kitLogsDir = (): string => path.join(kitHome(), 'logs');
export const kitLockFile = (): string =>
  path.join(kitHome(), '.operation.lock');
export const kitSessionTokenFile = (): string =>
  path.join(kitHome(), '.session-token');

/** Busca un archivo subiendo por directorios (máx. 8 niveles). */
const findUp = (fileName: string): string | null => {
  let dir = __dirname;
  for (let level = 0; level < 8; level++) {
    const candidate = path.join(dir, fileName);
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
};

/**
 * Ruta de `compose.kit.yml` que ejecuta Compose. Orden: override explícito,
 * copia en el directorio del Kit (instalación empaquetada) y búsqueda
 * ascendente desde este módulo (funciona igual desde `src/` con tsx que desde
 * `dist/` compilado, tanto en el monorepo como en el paquete release).
 */
export const composeFile = (): string => {
  const override = process.env.UXIDEOAR_KIT_COMPOSE?.trim();
  if (override) return path.resolve(override);
  const inKitHome = path.join(kitHome(), 'compose.kit.yml');
  if (existsSync(inKitHome)) return inKitHome;
  return (
    findUp('compose.kit.yml') ?? path.join(process.cwd(), 'compose.kit.yml')
  );
};

/** Override de desarrollo (`compose.kit.local.yml`); null si no existe. */
export const composeLocalFile = (): string | null => {
  const override = process.env.UXIDEOAR_KIT_COMPOSE_LOCAL?.trim();
  if (override) return path.resolve(override);
  const inKitHome = path.join(kitHome(), 'compose.kit.local.yml');
  if (existsSync(inKitHome)) return inKitHome;
  return findUp('compose.kit.local.yml');
};

/** Crea el directorio del Kit y sus subcarpetas si faltan (idempotente). */
export const ensureKitHome = async (): Promise<void> => {
  await mkdir(kitHome(), { recursive: true });
  await mkdir(kitBackupsDir(), { recursive: true });
  await mkdir(kitLogsDir(), { recursive: true });
};
