import { Inject, Injectable } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  OBJECT_STORAGE,
  type ObjectStoragePort,
} from '../../../common/infrastructure/object-storage/object-storage.port';
import { assetObjectKey } from '../../../common/infrastructure/object-storage/storage-keys';
import type { BackgroundLookup } from './ffmpeg-render-engine';
import { buildLastFrameArgs } from './ffmpeg-scene-motion';
import { runProcessWithSpawn } from './process-runner';

/** Last frame of a clip as PNG bytes. */
export const extractLastFrame = async (clipPath: string): Promise<Buffer> => {
  const directory = await mkdtemp(join(tmpdir(), 'uxideoar-frame-'));
  const framePath = join(directory, 'last.png');
  try {
    await runProcessWithSpawn('ffmpeg', buildLastFrameArgs(clipPath, framePath));
    return await readFile(framePath);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

/**
 * Resolves `backgroundId` to a file on disk before the render starts.
 *
 * The lookup is preloaded because the engine builds one ffmpeg command: it
 * cannot await a database round trip in the middle of assembling arguments.
 */
@Injectable()
export class AssetBackgrounds {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStoragePort,
  ) {}

  /** File of one audio asset, or null when it is not the caller's. */
  async musicPathFor(ownerId: number | null, assetId: number | null): Promise<string | null> {
    if (ownerId === null || assetId === null) {
      return null;
    }
    const row = await this.prisma.userAsset.findFirst({
      where: { id: assetId, userId: ownerId },
      select: { storedPath: true },
    });
    if (row === null) return null;
    return this.storage.ensureLocal(assetObjectKey(row.storedPath));
  }

  async forOwner(ownerId: number | null): Promise<BackgroundLookup> {
    if (ownerId === null) {
      return { pathFor: () => null };
    }
    const rows = await this.prisma.userAsset.findMany({
      where: { userId: ownerId },
      select: { id: true, storedPath: true },
    });
    const paths = new Map<number, string>();
    await Promise.all(
      rows.map(async (row) => {
        paths.set(row.id, await this.storage.ensureLocal(assetObjectKey(row.storedPath)));
      }),
    );
    return { pathFor: (assetId: number) => paths.get(assetId) ?? null };
  }
}
