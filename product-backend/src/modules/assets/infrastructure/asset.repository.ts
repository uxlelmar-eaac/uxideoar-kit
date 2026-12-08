import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  OBJECT_STORAGE,
  type ObjectStoragePort,
} from '../../../common/infrastructure/object-storage/object-storage.port';
import {
  assetObjectKey,
  assetRelativePath,
} from '../../../common/infrastructure/object-storage/storage-keys';
import type { AssetKind } from '../domain/asset';

export interface AssetRecord {
  id: number;
  kind: AssetKind | string;
  name: string;
  mimeType: string;
  byteSize: number;
  storedPath: string;
  origin: string;
  prompt: string | null;
  title: string | null;
  favorite: boolean;
  tags: string[];
  folderId: string | null;
  checksum: string | null;
  createdAt: Date;
}

export interface AssetChanges {
  title?: string | null;
  favorite?: boolean;
  tags?: string[];
  folderId?: string | null;
}

@Injectable()
export class AssetRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(OBJECT_STORAGE) private readonly storage: ObjectStoragePort,
  ) {}

  listForUser(userId: number): Promise<AssetRecord[]> {
    return this.prisma.userAsset.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
  }

  findForUser(userId: number, id: number): Promise<AssetRecord | null> {
    return this.prisma.userAsset.findFirst({ where: { id, userId } });
  }

  async create(params: {
    kind: string;
    userId: number;
    name: string;
    mimeType: string;
    byteSize: number;
    storedPath: string;
    origin?: string;
    prompt?: string | null;
    checksum?: string | null;
  }): Promise<AssetRecord> {
    return this.prisma.userAsset.create({
      data: { ...params },
    });
  }

  update(userId: number, id: number, changes: AssetChanges): Promise<AssetRecord> {
    return this.prisma.userAsset.update({ where: { id, userId }, data: changes });
  }

  async updateMany(userId: number, ids: number[], changes: AssetChanges): Promise<number> {
    const { count } = await this.prisma.userAsset.updateMany({
      where: { userId, id: { in: ids } },
      data: changes,
    });
    return count;
  }

  findManyForUser(userId: number, ids: number[]): Promise<AssetRecord[]> {
    return this.prisma.userAsset.findMany({ where: { userId, id: { in: ids } } });
  }

  async setChecksum(id: number, checksum: string): Promise<void> {
    await this.prisma.userAsset.update({ where: { id }, data: { checksum } });
  }

  async deleteForUser(userId: number, id: number): Promise<boolean> {
    const { count } = await this.prisma.userAsset.deleteMany({ where: { id, userId } });
    return count === 1;
  }

  /**
   * Escribe el binario (disco o R2) y devuelve la ruta relativa que se guarda
   * en la fila (`userId/uuid.ext`), compatible con datos previos.
   */
  async writeFile(
    userId: number,
    extension: string,
    bytes: Buffer,
    mimeType = 'application/octet-stream',
  ): Promise<string> {
    const relative = `${userId}/${randomUUID()}.${extension}`;
    await this.storage.put(assetObjectKey(relative), bytes, mimeType);
    return relative;
  }

  readFile(relativePath: string): Promise<Buffer> {
    return this.storage.get(assetObjectKey(relativePath));
  }

  /** Ruta absoluta local para ffmpeg (materializa desde R2 si hace falta). */
  ensureLocalFile(relativePath: string): Promise<string> {
    return this.storage.ensureLocal(assetObjectKey(relativePath));
  }

  async removeFile(relativePath: string): Promise<void> {
    await this.storage.remove(assetObjectKey(relativePath));
  }

  publicUrlFor(relativePath: string): string | null {
    return this.storage.publicUrl(assetObjectKey(relativePath));
  }

  /** Normaliza una clave de objeto a la ruta relativa de la fila. */
  toRelativePath(objectKey: string): string {
    return assetRelativePath(objectKey);
  }
}
