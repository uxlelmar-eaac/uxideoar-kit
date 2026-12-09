import { createHash } from 'node:crypto';
import { mkdtemp, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AssetCacheService } from './asset-cache.service';

describe('AssetCacheService', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'uxideoar-cache-test-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('downloads once and returns cache hit on second request without calling fetch', async () => {
    const payload = Buffer.from('imagen-de-prueba-uxideoar');
    const sha256 = createHash('sha256').update(payload).digest('hex');
    const fetcher = jest.fn(async () => new Response(payload, { status: 200 }));

    const cache = new AssetCacheService(dir, 1024 * 1024);
    const first = await cache.ensureCached({
      sha256,
      fallbackKey: 'assets/1/a.png',
      downloadUrl: 'https://r2.example.com/a.png',
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(first.hit).toBe(false);
    expect(first.sha256).toBe(sha256);
    expect(fetcher).toHaveBeenCalledTimes(1);

    const second = await cache.ensureCached({
      sha256,
      fallbackKey: 'assets/1/a.png',
      downloadUrl: 'https://r2.example.com/a.png',
      fetcher: fetcher as unknown as typeof fetch,
    });
    expect(second.hit).toBe(true);
    expect(second.localPath).toBe(first.localPath);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('evicts oldest files when exceeding maxBytes quota', async () => {
    const bufA = Buffer.alloc(60, 0x41);
    const bufB = Buffer.alloc(60, 0x42);
    const shaA = createHash('sha256').update(bufA).digest('hex');
    const shaB = createHash('sha256').update(bufB).digest('hex');

    const cache = new AssetCacheService(dir, 80);
    const resA = await cache.ensureCached({
      sha256: shaA,
      fallbackKey: 'a',
      downloadUrl: 'https://r2.example.com/a',
      fetcher: (async () => new Response(bufA, { status: 200 })) as unknown as typeof fetch,
    });
    // Marca A como más viejo para que LRU lo evicte primero.
    const older = new Date(Date.now() - 60_000);
    await utimes(resA.localPath, older, older);

    await cache.ensureCached({
      sha256: shaB,
      fallbackKey: 'b',
      downloadUrl: 'https://r2.example.com/b',
      fetcher: (async () => new Response(bufB, { status: 200 })) as unknown as typeof fetch,
    });

    expect(await cache.exists(shaA)).toBe(false);
    expect(await cache.exists(shaB)).toBe(true);
  });
});
