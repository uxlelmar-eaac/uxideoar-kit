import { Injectable, Logger } from '@nestjs/common';
import { createReadStream, promises as fs } from 'node:fs';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import type { ObjectReadStream, ObjectStoragePort } from './object-storage.port';
import { storageLocalRoot } from './storage-paths';

/**
 * Disco local bajo una sola raíz (`STORAGE_LOCAL_DIR` / `var/media`).
 * La clave incluye el dominio: `assets/12/uuid.png` → `{root}/assets/12/uuid.png`.
 */
@Injectable()
export class LocalObjectStorage implements ObjectStoragePort {
  private readonly logger = new Logger(LocalObjectStorage.name);

  constructor(private readonly rootDir: string = storageLocalRoot()) {}

  driver(): 'local' | 'r2' {
    return 'local';
  }

  private resolveKey(key: string): string {
    const safe = normalize(key)
      .replace(/\\/g, '/')
      .replace(/^(\.\.\/)+/, '')
      .replace(/^\/+/, '');
    if (!safe || safe.split('/').length < 2) {
      throw new Error(`Clave de almacenamiento inválida: ${key}`);
    }
    const root = resolve(this.rootDir);
    const absolute = resolve(root, safe);
    if (absolute !== root && !absolute.startsWith(root + sep)) {
      throw new Error(`Clave de almacenamiento fuera del raíz: ${key}`);
    }
    return absolute;
  }

  async put(key: string, body: Buffer, _mimeType: string): Promise<void> {
    void _mimeType;
    const path = this.resolveKey(key);
    await fs.mkdir(dirname(path), { recursive: true });
    await fs.writeFile(path, body);
  }

  get(key: string): Promise<Buffer> {
    return fs.readFile(this.resolveKey(key));
  }

  async open(key: string): Promise<ObjectReadStream> {
    const path = this.resolveKey(key);
    const info = await fs.stat(path);
    return {
      body: createReadStream(path),
      contentType: null,
      contentLength: info.size,
    };
  }

  async exists(key: string): Promise<boolean> {
    try {
      const info = await fs.stat(this.resolveKey(key));
      return info.isFile();
    } catch {
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await fs.rm(this.resolveKey(key), { force: true });
    } catch (error) {
      this.logger.warn(
        `No se pudo borrar ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async ensureLocal(key: string): Promise<string> {
    const path = this.resolveKey(key);
    await fs.access(path);
    return path;
  }

  publicUrl(_key: string): string | null {
    void _key;
    return null;
  }
}

/** @deprecated Usa `storageLocalRoot()`; se mantiene por imports existentes. */
export const defaultLocalStorageRoot = (): string => storageLocalRoot();

/** Compat: algunos tests/imports antiguos esperaban varias raíces. */
export const defaultLocalStorageRoots = (): {
  assets: string;
  avatars: string;
  renders: string;
} => {
  const root = storageLocalRoot();
  return {
    assets: join(root, 'assets'),
    avatars: join(root, 'avatars'),
    renders: join(root, 'renders'),
  };
};
