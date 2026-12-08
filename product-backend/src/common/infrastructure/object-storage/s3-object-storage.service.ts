import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { createWriteStream, promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import type { Readable } from 'node:stream';
import type { ObjectReadStream, ObjectStoragePort } from './object-storage.port';
import { storageLocalRoot } from './storage-paths';

/**
 * Cloudflare R2 (API S3-compatible).
 * Patrón alineado con uxinvitar `S3StorageService` y uxfitnessar `CloudflareR2Service`.
 */
@Injectable()
export class S3ObjectStorage implements ObjectStoragePort {
  private readonly logger = new Logger(S3ObjectStorage.name);
  private client: S3Client | null = null;

  constructor(private readonly config: ConfigService) {}

  driver(): 'local' | 'r2' {
    return 'r2';
  }

  private get accountId(): string {
    return (this.config.get<string>('CLOUDFLARE_R2_ACCOUNT_ID') ?? '').trim();
  }

  private get accessKeyId(): string {
    return (this.config.get<string>('CLOUDFLARE_R2_ACCESS_KEY_ID') ?? '').trim();
  }

  private get secretAccessKey(): string {
    return (this.config.get<string>('CLOUDFLARE_R2_SECRET_ACCESS_KEY') ?? '').trim();
  }

  private get bucket(): string {
    return (this.config.get<string>('CLOUDFLARE_R2_BUCKET') ?? '').trim();
  }

  isConfigured(): boolean {
    return Boolean(
      this.accountId && this.accessKeyId && this.secretAccessKey && this.bucket,
    );
  }

  private getClient(): S3Client {
    if (!this.client) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${this.accountId}.r2.cloudflarestorage.com`,
        forcePathStyle: true,
        credentials: {
          accessKeyId: this.accessKeyId,
          secretAccessKey: this.secretAccessKey,
        },
        // AWS SDK ≥3.729 firma CRC32 vacío; R2 lo rechaza. Cloudflare: WHEN_REQUIRED.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
      });
    }
    return this.client;
  }

  async put(key: string, body: Buffer, mimeType: string): Promise<void> {
    await this.getClient().send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
        ContentLength: body.length,
      }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const res = await this.getClient().send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    const body = res.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of body) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  async open(key: string): Promise<ObjectReadStream> {
    const res = await this.getClient().send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    return {
      body: res.Body as Readable,
      contentType: res.ContentType ?? null,
      contentLength: res.ContentLength ?? null,
    };
  }

  async exists(key: string): Promise<boolean> {
    try {
      await this.getClient().send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await this.getClient().send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      this.logger.warn(
        `No se pudo eliminar ${key}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Materializa el objeto bajo la raíz local del prefijo (p. ej. ASSETS_DIR)
   * para que ffmpeg pueda leer una ruta de archivo.
   */
  async ensureLocal(key: string): Promise<string> {
    const localPath = this.localMirrorPath(key);
    try {
      await fs.access(localPath);
      return localPath;
    } catch {
      // No está en caché: se descarga.
    }
    await fs.mkdir(dirname(localPath), { recursive: true });
    const opened = await this.open(key);
    await pipeline(opened.body, createWriteStream(localPath));
    return localPath;
  }

  publicUrl(key: string): string | null {
    const base = (this.config.get<string>('CLOUDFLARE_R2_PUBLIC_URL') ?? '').trim();
    if (!base) return null;
    const normalized = base.replace(/\/+$/, '');
    const withScheme = /^https?:\/\//i.test(normalized)
      ? normalized
      : `https://${normalized}`;
    return `${withScheme}/${key}`;
  }

  /** URL firmada PUT para subida directa del navegador (como uxinvitar). */
  async presignUpload(params: {
    key: string;
    mimeType: string;
    expiresInSeconds?: number;
  }): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.mimeType,
    });
    return getSignedUrl(this.getClient(), command, {
      expiresIn: params.expiresInSeconds ?? 600,
      signableHeaders: new Set(['content-type']),
    });
  }

  async presignRead(key: string, expiresInSeconds = 3600): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.getClient(), command, {
      expiresIn: expiresInSeconds,
    });
  }

  async removePrefix(prefix: string): Promise<number> {
    const normalized = prefix.replace(/\\/g, '/').replace(/^\/+/, '');
    const withSlash = normalized.endsWith('/') ? normalized : `${normalized}/`;
    let removed = 0;
    let token: string | undefined;
    do {
      const page = await this.getClient().send(
        new ListObjectsV2Command({
          Bucket: this.bucket,
          Prefix: withSlash,
          ContinuationToken: token,
        }),
      );
      for (const item of page.Contents ?? []) {
        if (!item.Key) continue;
        await this.remove(item.Key);
        removed += 1;
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return removed;
  }

  private localMirrorPath(key: string): string {
    const safe = key.replace(/\\/g, '/').replace(/^\/+/, '');
    return join(storageLocalRoot(), safe);
  }
}
