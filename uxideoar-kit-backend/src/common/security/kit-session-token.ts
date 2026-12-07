import { randomBytes } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { chmod } from 'node:fs/promises';
import { ensureKitHome, kitSessionTokenFile } from '../config/kit-paths';

/**
 * Token de sesión local (`KIT_SESSION_TOKEN`). El navegador NUNCA lo conoce:
 * el BFF del panel lo inyecta server-side en cada petición a esta API. Orden
 * de resolución: variable de entorno -> archivo `<kitHome>/.session-token`
 * (0600) -> se genera y persiste. `clearSessionToken` lo borra al apagar.
 */

let cachedToken: string | null = null;

export const getSessionToken = async (): Promise<string> => {
  if (cachedToken) return cachedToken;
  const fromEnv = process.env.KIT_SESSION_TOKEN?.trim();
  if (fromEnv) {
    cachedToken = fromEnv;
    return cachedToken;
  }
  const target = kitSessionTokenFile();
  try {
    const fromFile = (await readFile(target, 'utf8')).trim();
    if (fromFile.length >= 32) {
      cachedToken = fromFile;
      return cachedToken;
    }
  } catch {
    // No existe todavía: se genera abajo.
  }
  const token = randomBytes(32).toString('hex');
  await ensureKitHome();
  await writeFile(target, `${token}\n`, 'utf8');
  if (process.platform !== 'win32')
    await chmod(target, 0o600).catch(() => undefined);
  cachedToken = token;
  return cachedToken;
};

/** Borra el archivo del token (apagado limpio de `uxideoar-kit panel`). */
export const clearSessionToken = async (): Promise<void> => {
  cachedToken = null;
  await unlink(kitSessionTokenFile()).catch(() => undefined);
};
