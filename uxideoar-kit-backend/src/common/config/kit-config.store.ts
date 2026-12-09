import { chmod, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { kitConfigFile, kitEnvFile, kitHome } from './kit-paths';
import { parseDotEnv, serializeDotEnv } from './dot-env-file';

/**
 * Persistencia del estado del Kit en el host:
 * - `kit.config.json`: preferencias NO secretas (puertos, perfiles, modo build).
 * - `.env`: secretos y configuración del stack (modo 0600 en POSIX).
 * Ambos se escriben de forma atómica (`*.tmp` -> `rename`).
 */

export const OFFICIAL_CLOUD_API_URL = (
  process.env.UXIDEOAR_CLOUD_API_URL ?? 'https://api.uxideoar.com'
).replace(/\/+$/, '');

export const OFFICIAL_CLOUD_WEB_URL = (
  process.env.UXIDEOAR_CLOUD_WEB_URL ?? 'https://app.uxideoar.com'
).replace(/\/+$/, '');

export const kitConfigSchema = z.object({
  uiPort: z.coerce.number().int().min(1024).max(65535).default(3080),
  bindHost: z.string().default('127.0.0.1'),
  activeProfiles: z.array(z.string()).default([]),
  localBuild: z.boolean().default(false),
  version: z.string().default('0.2.0'),
  kitMode: z.enum(['cloud-agent', 'standalone']).default('cloud-agent'),
  cloudApiUrl: z.string().default(OFFICIAL_CLOUD_API_URL),
  cloudWebUrl: z.string().default(OFFICIAL_CLOUD_WEB_URL),
  outputDir: z.string().default(''),
  cacheMaxGb: z.coerce.number().min(1).max(200).default(5),
});

export type KitConfig = z.infer<typeof kitConfigSchema>;

export const DEFAULT_KIT_CONFIG: KitConfig = {
  uiPort: 3080,
  bindHost: '127.0.0.1',
  activeProfiles: [],
  localBuild: false,
  version: '0.2.0',
  kitMode: 'cloud-agent',
  cloudApiUrl: OFFICIAL_CLOUD_API_URL,
  cloudWebUrl: OFFICIAL_CLOUD_WEB_URL,
  outputDir: '',
  cacheMaxGb: 5,
};

/** Lee `kit.config.json`; si falta o está corrupto devuelve el default. */
export const readKitConfig = async (): Promise<KitConfig> => {
  try {
    const text = await readFile(kitConfigFile(), 'utf8');
    const parsed = kitConfigSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : { ...DEFAULT_KIT_CONFIG };
  } catch {
    return { ...DEFAULT_KIT_CONFIG };
  }
};

/** Escribe `kit.config.json` de forma atómica (0600: no guarda secretos pero es estado del Kit). */
export const writeKitConfig = async (config: KitConfig): Promise<void> => {
  const target = kitConfigFile();
  const tmp = `${target}.tmp`;
  await writeFile(tmp, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  await chmod(tmp, 0o600).catch(() => undefined);
  await rename(tmp, target);
};

/** Lee el `.env` del Kit como registro plano; `null` si aún no existe. */
export const readKitEnvRecord = async (): Promise<Record<
  string,
  string
> | null> => {
  try {
    const text = await readFile(kitEnvFile(), 'utf8');
    return parseDotEnv(text);
  } catch {
    return null;
  }
};

/**
 * Escritura atómica del `.env` del Kit: `rename` es atómico en POSIX, así que
 * un corte de luz nunca deja un `.env` a medias. Modo `0600` en POSIX.
 */
export const writeKitEnvRecord = async (
  record: Record<string, string>,
): Promise<void> => {
  const target = kitEnvFile();
  const tmp = `${target}.tmp`;
  await writeFile(tmp, `${serializeDotEnv(record)}\n`, 'utf8');
  if (process.platform !== 'win32') await chmod(tmp, 0o600);
  await rename(tmp, target);
};

/** ¿Existe ya el `.env` del Kit? (decide primer arranque vs. actualización) */
export const kitEnvExists = async (): Promise<boolean> => {
  try {
    await stat(kitEnvFile());
    return true;
  } catch {
    return false;
  }
};

/** Ruta de datos del Kit, para mostrarla en UI/CLI. */
export const kitHomeDisplay = (): string => kitHome();
