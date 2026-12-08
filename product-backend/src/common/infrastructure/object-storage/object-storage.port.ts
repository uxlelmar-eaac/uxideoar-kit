import type { Readable } from 'node:stream';

export const OBJECT_STORAGE = Symbol('OBJECT_STORAGE');

export interface ObjectReadStream {
  body: Readable;
  contentType: string | null;
  contentLength: number | null;
}

/**
 * Almacenamiento de binarios multimedia (API S3-compatible o disco).
 * Misma idea que uxinvitar (`S3StorageService`) y uxfitnessar (`StoragePort`):
 * `STORAGE_DRIVER=local|r2`.
 */
export interface ObjectStoragePort {
  /** `r2` cuando el driver remoto está activo; si no, disco local. */
  driver(): 'local' | 'r2';

  put(key: string, body: Buffer, mimeType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  open(key: string): Promise<ObjectReadStream>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;

  /**
   * Ruta absoluta en disco para ffmpeg y sidecars.
   * En local es el propio fichero; en R2 se materializa bajo la caché local.
   */
  ensureLocal(key: string): Promise<string>;

  /** URL pública CDN si hay `CLOUDFLARE_R2_PUBLIC_URL`; si no, null. */
  publicUrl(key: string): string | null;

  /** Borra todas las claves bajo un prefijo (p. ej. `renders/{jobId}/`). */
  removePrefix?(prefix: string): Promise<number>;
}
