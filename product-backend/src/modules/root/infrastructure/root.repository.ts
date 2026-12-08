import { Prisma } from '@prisma/client';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { withDeleted } from '../../../common/infrastructure/database/soft-delete.extension';
import {
  buildPendingPurgeData,
  buildRestoreData,
  buildTrashData,
} from '../../../common/domain/soft-delete';
import { UserRole } from '../../auth/domain/user-role.type';

const userListSelect = {
  id: true,
  uuid: true,
  email: true,
  username: true,
  name: true,
  role: true,
  isEmailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  plan: true,
  isDeleted: true,
  deletionStage: true,
  deletedAt: true,
  deletedBy: true,
  deleteReason: true,
  purgeRequestedAt: true,
} satisfies Prisma.UserSelect;

const userMutationSelect = {
  id: true,
  uuid: true,
  email: true,
  username: true,
  name: true,
  role: true,
  isDeleted: true,
  deletionStage: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class RootRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Cliente con filtrado de borrado automático.
  private get users() {
    return this.prisma.x.user;
  }

  /** Construye el `where` del listado del panel ROOT (búsqueda + filtro por rol). */
  private buildUserListWhere(options: {
    role?: string;
    search?: string;
  }): Prisma.UserWhereInput {
    const { role, search } = options;
    const where: Prisma.UserWhereInput = {};
    if (role) {
      where.role = role as UserRole;
    }
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { username: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
      ];
    }
    return where;
  }

  async findAllUsers(options: {
    skip?: number;
    take?: number;
    role?: string;
    search?: string;
    includeDeleted?: boolean;
  }) {
    const {
      skip = 0,
      take = 10,
      role,
      search,
      includeDeleted = false,
    } = options;

    const args = {
      where: this.buildUserListWhere({ role, search }),
      skip,
      take,
      orderBy: { createdAt: 'desc' as const },
      select: userListSelect,
    };

    return await this.users.findMany(includeDeleted ? withDeleted(args) : args);
  }

  /**
   * Listado + total en UNA transacción.
   *
   * Con `Promise.all` de `findMany` + `count` cada consulta ve un snapshot
   * distinto: si alguien crea o borra usuarios entre ambas, la paginación
   * devuelve un `total` incoherente con las filas (páginas fantasma o filas
   * repetidas). `$transaction` fuerza un único snapshot consistente.
   */
  async findAllUsersWithCount(options: {
    skip?: number;
    take?: number;
    role?: string;
    search?: string;
    includeDeleted?: boolean;
  }): Promise<{ users: unknown[]; total: number }> {
    const {
      skip = 0,
      take = 10,
      role,
      search,
      includeDeleted = false,
    } = options;

    // `where` se construye DOS veces a propósito: la extensión de borrado
    // lógico muta el objeto `where` que recibe (le inyecta `isDeleted`), así
    // que compartir la misma referencia entre `findMany` y `count` acoplaría
    // ambas consultas a través de un efecto secundario.
    const findArgs = {
      where: this.buildUserListWhere({ role, search }),
      skip,
      take,
      orderBy: { createdAt: 'desc' as const },
      select: userListSelect,
    };
    const countArgs = { where: this.buildUserListWhere({ role, search }) };

    const [users, total] = await this.prisma.x.$transaction([
      this.users.findMany(includeDeleted ? withDeleted(findArgs) : findArgs),
      this.users.count(includeDeleted ? withDeleted(countArgs) : countArgs),
    ]);

    return { users: users, total: total };
  }

  async findAllByEmail(
    email: string,
    options: {
      skip?: number;
      take?: number;
      includeDeleted?: boolean;
    } = {},
  ) {
    const { skip = 0, take = 10, includeDeleted = false } = options;

    const args = {
      where: {
        email: { contains: email, mode: 'insensitive' as const },
      },
      skip,
      take,
      orderBy: { createdAt: 'desc' as const },
      select: userListSelect,
    };

    return await this.users.findMany(includeDeleted ? withDeleted(args) : args);
  }

  /** Búsqueda por email + total en una sola transacción (mismo motivo que arriba). */
  async findAllByEmailWithCount(
    email: string,
    options: {
      skip?: number;
      take?: number;
      includeDeleted?: boolean;
    } = {},
  ): Promise<{ users: unknown[]; total: number }> {
    const { skip = 0, take = 10, includeDeleted = false } = options;

    // Objetos `where` independientes: la extensión de borrado lógico muta el
    // que recibe (ver `findAllUsersWithCount`).
    const buildWhere = () => ({
      email: { contains: email, mode: 'insensitive' as const },
    });

    const findArgs = {
      where: buildWhere(),
      skip,
      take,
      orderBy: { createdAt: 'desc' as const },
      select: userListSelect,
    };
    const countArgs = { where: buildWhere() };

    const [users, total] = await this.prisma.x.$transaction([
      this.users.findMany(includeDeleted ? withDeleted(findArgs) : findArgs),
      this.users.count(includeDeleted ? withDeleted(countArgs) : countArgs),
    ]);

    return { users: users, total: total };
  }

  async countUsers(options: {
    role?: string;
    search?: string;
    includeDeleted?: boolean;
  }) {
    const { role, search, includeDeleted = false } = options;

    const args = { where: this.buildUserListWhere({ role, search }) };
    return await this.users.count(includeDeleted ? withDeleted(args) : args);
  }

  async countUsersByEmail(
    email: string,
    options: { includeDeleted?: boolean } = {},
  ) {
    const { includeDeleted = false } = options;

    const args = {
      where: {
        email: { contains: email, mode: 'insensitive' as const },
      },
    };

    return await this.users.count(includeDeleted ? withDeleted(args) : args);
  }

  async findUserById(id: number, includeDeleted: boolean = false) {
    const args = {
      where: { id },
      select: userListSelect,
    };

    return await this.users.findFirst(
      includeDeleted ? withDeleted(args) : args,
    );
  }

  async updateUser(id: number, data: Prisma.UserUpdateInput) {
    return await this.users.update({
      where: { id },
      data,
      select: {
        id: true,
        uuid: true,
        email: true,
        username: true,
        name: true,
        role: true,
        isEmailVerified: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        plan: true,
      },
    });
  }

  /** Etapa 1: enviar a la papelera (recuperable). */
  async moveUserToTrash(id: number, actorId?: number, reason?: string) {
    return await this.users.update({
      where: { id },
      data: buildTrashData({ actorId, reason }),
      select: userMutationSelect,
    });
  }

  /** Etapa 2: marcar para purga definitiva (sigue recuperable hasta la purga física). */
  async markUserForPurge(id: number, actorId?: number, reason?: string) {
    return await this.users.update({
      where: { id },
      data: buildPendingPurgeData({ actorId, reason }),
      select: userMutationSelect,
    });
  }

  /** Restaurar desde cualquier etapa de borrado. */
  async restoreUser(id: number) {
    return await this.users.update({
      where: { id },
      data: buildRestoreData(),
      select: userMutationSelect,
    });
  }

  /** Purga física definitiva. Solo debe llamarse tras validar la etapa en el servicio. */
  async purgeUser(id: number) {
    return await this.prisma.user.delete({ where: { id } });
  }

  async changeUserRole(id: number, role: UserRole) {
    return await this.users.update({
      where: { id },
      data: { role },
      select: {
        id: true,
        email: true,
        username: true,
        name: true,
        role: true,
        updatedAt: true,
      },
    });
  }

  async updateUserPassword(id: number, passwordHash: string) {
    return await this.users.update({
      where: { id },
      data: { passwordHash },
    });
  }

  /** Los tres contadores del dashboard, en una transacción: cifras coherentes entre sí. */
  async getPlatformStats() {
    const [active, trashed, pendingPurge] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { isDeleted: false } }),
      this.prisma.user.count({ where: { deletionStage: 'TRASHED' } }),
      this.prisma.user.count({ where: { deletionStage: 'PENDING_PURGE' } }),
    ]);
    return { users: active, trashed, pendingPurge };
  }
}
