import { join, resolve } from 'node:path';

/**
 * Una sola carpeta local para todo el multimedia.
 *
 * Dev/Kit: `var/media/`
 * Docker:  `/data/media` (`STORAGE_LOCAL_DIR`)
 *
 * Subcarpetas fijas:
 *   assets/  avatars/  renders/  studio/
 */

export const storageLocalRoot = (): string =>
  resolve(
    process.env.STORAGE_LOCAL_DIR ?? join(process.cwd(), 'var', 'media'),
  );

export const assetsDir = (): string =>
  resolve(process.env.ASSETS_DIR ?? join(storageLocalRoot(), 'assets'));

export const avatarsDir = (): string =>
  resolve(
    process.env.AVATARS_STORAGE_DIR ?? join(storageLocalRoot(), 'avatars'),
  );

export const rendersDir = (): string =>
  resolve(
    process.env.RENDER_WORKSPACE_DIR ?? join(storageLocalRoot(), 'renders'),
  );

export const studioDir = (): string =>
  resolve(
    process.env.STUDIO_STORAGE_DIR ?? join(storageLocalRoot(), 'studio'),
  );
