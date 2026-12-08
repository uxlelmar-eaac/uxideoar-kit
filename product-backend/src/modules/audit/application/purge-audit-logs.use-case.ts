import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';

@Injectable()
export class PurgeAuditLogsUseCase {
  constructor(private readonly prisma: PrismaService) {}

  /** Elimina registros anteriores a `before` (solo invocar con política ROOT). */
  async execute(before: Date): Promise<{ deleted: number }> {
    const res = await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return { deleted: res.count };
  }
}
