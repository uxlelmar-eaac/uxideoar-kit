import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { isAbsolute, join, normalize, relative, resolve } from 'node:path';
import { getObjectStorage } from '../../../common/infrastructure/object-storage/object-storage.accessor';
import { avatarObjectKey } from '../../../common/infrastructure/object-storage/storage-keys';
import { avatarsDir } from '../../../common/infrastructure/object-storage/storage-paths';

/**
 * Shots live in `{STORAGE_LOCAL_DIR}/avatars/<avatarId>/` (default `var/media/avatars`),
 * outside the user's library. Paths in the DB are relative to that folder.
 *
 * Con `STORAGE_DRIVER=r2` también se replica en Cloudflare R2
 * (`avatars/<id>/<file>`); el disco local sigue siendo el scratch de matte/ffmpeg.
 */
export const avatarsRoot = (): string => avatarsDir();

const AVATAR_ID = /^[0-9a-f-]{36}$/i;
const FILE_NAME = /^[a-z0-9][a-z0-9._-]{0,120}$/i;

export class AvatarStoragePathError extends Error {
  constructor() {
    super('Ruta de avatar inválida.');
    this.name = 'AvatarStoragePathError';
  }
}

export const avatarDir = (avatarId: string): string => {
  if (!AVATAR_ID.test(avatarId)) throw new AvatarStoragePathError();
  return join(avatarsRoot(), avatarId);
};

/** Absolute path of a file of the avatar, or an error when it would leave its folder. */
export const resolveAvatarFile = (
  avatarId: string,
  fileName: string,
): string => {
  const folder = avatarDir(avatarId);
  const target = resolve(folder, normalize(fileName));
  const inside = relative(folder, target);
  if (!inside || inside.startsWith('..') || isAbsolute(inside))
    throw new AvatarStoragePathError();
  return target;
};

export const safeShotFileName = (
  slot: string,
  version: number,
  extension = 'png',
): string => {
  const name = `${slot}.v${version}.${extension}`.replace(
    /[^a-z0-9._-]/gi,
    '_',
  );
  if (!FILE_NAME.test(name)) throw new AvatarStoragePathError();
  return name;
};

const mimeFor = (fileName: string): string => {
  if (/\.png$/i.test(fileName)) return 'image/png';
  if (/\.jpe?g$/i.test(fileName)) return 'image/jpeg';
  if (/\.webp$/i.test(fileName)) return 'image/webp';
  return 'application/octet-stream';
};

export const writeAvatarFile = async (
  avatarId: string,
  fileName: string,
  bytes: Buffer,
): Promise<string> => {
  const target = resolveAvatarFile(avatarId, fileName);
  await mkdir(avatarDir(avatarId), { recursive: true });
  await writeFile(target, bytes);
  const storage = getObjectStorage();
  if (storage?.driver() === 'r2') {
    await storage.put(avatarObjectKey(avatarId, fileName), bytes, mimeFor(fileName));
  }
  return fileName;
};

export const readAvatarFile = async (
  avatarId: string,
  fileName: string,
): Promise<Buffer> => {
  try {
    return await readFile(resolveAvatarFile(avatarId, fileName));
  } catch {
    const storage = getObjectStorage();
    if (!storage || storage.driver() !== 'r2') throw new AvatarStoragePathError();
    const bytes = await storage.get(avatarObjectKey(avatarId, fileName));
    await mkdir(avatarDir(avatarId), { recursive: true });
    await writeFile(resolveAvatarFile(avatarId, fileName), bytes);
    return bytes;
  }
};

export const avatarFileExists = async (
  avatarId: string,
  fileName: string,
): Promise<boolean> => {
  try {
    const info = await stat(resolveAvatarFile(avatarId, fileName));
    if (info.isFile()) return true;
  } catch {
    // Fall through to R2.
  }
  const storage = getObjectStorage();
  if (!storage || storage.driver() !== 'r2') return false;
  return storage.exists(avatarObjectKey(avatarId, fileName));
};

export const removeAvatarFile = async (
  avatarId: string,
  fileName: string,
): Promise<void> => {
  await rm(resolveAvatarFile(avatarId, fileName), { force: true });
  const storage = getObjectStorage();
  if (storage?.driver() === 'r2') {
    await storage.remove(avatarObjectKey(avatarId, fileName));
  }
};

/** Deleting an avatar deletes its folder (plan, «Datos»). */
export const removeAvatarDir = async (avatarId: string): Promise<void> => {
  await rm(avatarDir(avatarId), { recursive: true, force: true });
};

export const copyAvatarDir = async (
  fromId: string,
  toId: string,
): Promise<void> => {
  const source = avatarDir(fromId);
  const exists = await stat(source).catch(() => null);
  if (!exists) return;
  await cp(source, avatarDir(toId), { recursive: true });
  const storage = getObjectStorage();
  if (storage?.driver() !== 'r2') return;
  // Replica en R2 fichero a fichero (el directorio local ya está copiado).
  const { readdir } = await import('node:fs/promises');
  const names = await readdir(avatarDir(toId));
  await Promise.all(
    names.map(async (name) => {
      const bytes = await readFile(resolveAvatarFile(toId, name));
      await storage.put(avatarObjectKey(toId, name), bytes, mimeFor(name));
    }),
  );
};
