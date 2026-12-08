import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

export interface AssetFolderRecord {
  id: string;
  name: string;
  createdAt: Date;
  count: number;
}

@Injectable()
export class AssetFolderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listForOwner(ownerId: number): Promise<AssetFolderRecord[]> {
    const rows = await this.prisma.assetFolder.findMany({
      where: { ownerId },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, createdAt: true, _count: { select: { assets: true } } },
    });
    return rows.map(({ _count, ...row }) => ({ ...row, count: _count.assets }));
  }

  findForOwner(ownerId: number, id: string) {
    return this.prisma.assetFolder.findFirst({ where: { id, ownerId }, select: { id: true } });
  }

  findByName(ownerId: number, name: string) {
    return this.prisma.assetFolder.findFirst({
      where: { ownerId, name: { equals: name, mode: 'insensitive' } },
      select: { id: true },
    });
  }

  async create(ownerId: number, name: string): Promise<AssetFolderRecord> {
    const row = await this.prisma.assetFolder.create({ data: { ownerId, name } });
    return { id: row.id, name: row.name, createdAt: row.createdAt, count: 0 };
  }

  async rename(ownerId: number, id: string, name: string): Promise<boolean> {
    const { count } = await this.prisma.assetFolder.updateMany({ where: { id, ownerId }, data: { name } });
    return count === 1;
  }

  /** The files stay in the library, outside any folder (`SetNull`). */
  async remove(ownerId: number, id: string): Promise<boolean> {
    const { count } = await this.prisma.assetFolder.deleteMany({ where: { id, ownerId } });
    return count === 1;
  }
}
