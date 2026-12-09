import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import {
  access,
  mkdir,
  readdir,
  rename,
  rm,
  stat,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface CacheFetchResult {
  readonly localPath: string;
  readonly hit: boolean;
  readonly byteSize: number;
  readonly sha256: string;
}

const sanitizeHash = (raw: string): string =>
  raw.trim().toLowerCase().replace(/[^a-f0-9]/g, '');

/**
 * Caché local direccionada por contenido (SHA-256) para assets descargados
 * desde Cloudflare R2. Evita re-descargar fuentes, logos, imágenes o música
 * ya utilizados en renders previos y aplica poda LRU por cuota de disco.
 */
export class AssetCacheService {
  constructor(
    private readonly cacheDir: string,
    private readonly maxBytes: number = 5 * 1024 ** 3,
  ) {}

  async ensureCached(params: {
    sha256: string | null;
    fallbackKey: string;
    downloadUrl: string;
    fetcher?: typeof fetch;
  }): Promise<CacheFetchResult> {
    await mkdir(this.cacheDir, { recursive: true });
    const keyHash = params.sha256
      ? sanitizeHash(params.sha256)
      : createHash('sha256').update(params.fallbackKey, 'utf8').digest('hex');
    const targetPath = join(this.cacheDir, keyHash);

    try {
      const info = await stat(targetPath);
      if (info.isFile() && info.size > 0) {
        const now = new Date();
        await utimes(targetPath, now, now).catch(() => undefined);
        return {
          localPath: targetPath,
          hit: true,
          byteSize: info.size,
          sha256: keyHash,
        };
      }
    } catch {
      // Cache miss: descargar desde URL prefirmada.
    }

    const doFetch = params.fetcher ?? fetch;
    const response = await doFetch(params.downloadUrl);
    if (!response.ok) {
      throw new Error(
        `Error descargando asset (${response.status} ${response.statusText})`,
      );
    }

    const tmpPath = `${targetPath}.${Date.now()}.tmp`;
    const hasher = createHash('sha256');
    let byteSize = 0;

    if (response.body) {
      const nodeStream = Readable.fromWeb(
        response.body as unknown as import('node:stream/web').ReadableStream,
      );
      nodeStream.on('data', (chunk: Buffer) => {
        hasher.update(chunk);
        byteSize += chunk.length;
      });
      await pipeline(nodeStream, createWriteStream(tmpPath));
    } else {
      const buf = Buffer.from(await response.arrayBuffer());
      hasher.update(buf);
      byteSize = buf.length;
      await writeFile(tmpPath, buf);
    }

    const computedSha = hasher.digest('hex');
    if (params.sha256 && sanitizeHash(params.sha256) !== computedSha) {
      await rm(tmpPath, { force: true }).catch(() => undefined);
      throw new Error(
        `Checksum inválido al descargar asset: esperado ${params.sha256}, obtenido ${computedSha}`,
      );
    }

    await rename(tmpPath, targetPath);
    await this.enforceQuota().catch(() => undefined);

    return {
      localPath: targetPath,
      hit: false,
      byteSize,
      sha256: computedSha,
    };
  }

  async exists(sha256: string): Promise<boolean> {
    try {
      await access(join(this.cacheDir, sanitizeHash(sha256)));
      return true;
    } catch {
      return false;
    }
  }

  /** Poda LRU: elimina los ficheros menos recientes hasta quedar bajo `maxBytes`. */
  async enforceQuota(): Promise<number> {
    const names = await readdir(this.cacheDir).catch(() => []);
    const entries: Array<{ path: string; size: number; mtimeMs: number }> = [];
    let total = 0;

    for (const name of names) {
      if (name.endsWith('.tmp')) continue;
      const full = join(this.cacheDir, name);
      const info = await stat(full).catch(() => null);
      if (!info || !info.isFile()) continue;
      entries.push({ path: full, size: info.size, mtimeMs: info.mtimeMs });
      total += info.size;
    }

    if (total <= this.maxBytes) return 0;

    entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
    let evicted = 0;
    for (const entry of entries) {
      if (total <= this.maxBytes) break;
      await rm(entry.path, { force: true }).catch(() => undefined);
      total -= entry.size;
      evicted += 1;
    }
    return evicted;
  }
}
