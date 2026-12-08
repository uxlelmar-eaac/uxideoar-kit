import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import type { ModuleAccessLevel, ModuleGrant } from '../domain/platform-module';

/**
 * Persistence for explicit grants. There is no row without a grant: an absent
 * row means "use the module default", which is what keeps the table small and
 * the defaults in code.
 */
@Injectable()
export class ModuleGrantRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: number): Promise<ModuleGrant[]> {
    const rows = await this.prisma.userModuleGrant.findMany({ where: { userId } });
    return rows.map((row) => ({
      moduleId: row.moduleId,
      level: row.level as ModuleAccessLevel,
    }));
  }

  /** Replaces the whole matrix for one user in a single transaction. */
  async replaceForUser(
    userId: number,
    grants: readonly ModuleGrant[],
    grantedByUserId: number,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.userModuleGrant.deleteMany({ where: { userId } }),
      this.prisma.userModuleGrant.createMany({
        data: grants.map((grant) => ({
          userId,
          moduleId: grant.moduleId,
          level: grant.level,
          grantedByUserId,
        })),
      }),
    ]);
  }

  /** The owner of the grants: the matrix resolves with *their* role, not the caller's. */
  async findUser(userId: number): Promise<{ id: number; role: string } | null> {
    return this.prisma.user.findFirst({
      where: { id: userId, isDeleted: false },
      select: { id: true, role: true },
    });
  }
}
