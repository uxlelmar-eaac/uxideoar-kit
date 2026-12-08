import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import { withDeleted } from '../../../common/infrastructure/database/soft-delete.extension';
import {
  buildRestoreData,
  buildTrashData,
} from '../../../common/domain/soft-delete';
import { CreateUserDto } from '../contracts/create-user.dto';
import { UpdateUserDto } from '../contracts/update-user.dto';

/**
 * Proyección pública del usuario. Nunca incluye `passwordHash`,
 * `failedLoginAttempts` ni `lockedUntil`: cualquier lectura que acabe
 * serializándose en una respuesta HTTP debe usar este `select`.
 */
export const publicUserSelect = {
  id: true,
  uuid: true,
  email: true,
  username: true,
  name: true,
  role: true,
  plan: true,
  isEmailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * Proyección para escrituras. Superset de la pública con los campos del ciclo
 * de borrado lógico (los consume el panel ROOT) pero SIN material sensible.
 */
export const mutationUserSelect = {
  ...publicUserSelect,
  isDeleted: true,
  deletionStage: true,
  deletedAt: true,
  deletedBy: true,
  deleteReason: true,
  purgeRequestedAt: true,
} as const;

/**
 * Proyección con material sensible. SOLO para la validación de credenciales y
 * el cambio de contraseña: jamás debe salir del backend.
 */
export const credentialsUserSelect = {
  ...publicUserSelect,
  passwordHash: true,
  failedLoginAttempts: true,
  lockedUntil: true,
} as const;

/** Límite duro de página para cualquier listado de usuarios. */
export const MAX_USERS_PAGE_SIZE = 100;
export const DEFAULT_USERS_PAGE_SIZE = 20;

/** Normaliza skip/take para que ningún caller pueda pedir la tabla entera. */
export function normalizePagination(options?: {
  skip?: number;
  take?: number;
}) {
  const rawSkip = Number(options?.skip ?? 0);
  const rawTake = Number(options?.take ?? DEFAULT_USERS_PAGE_SIZE);
  const skip =
    Number.isFinite(rawSkip) && rawSkip > 0 ? Math.trunc(rawSkip) : 0;
  const take =
    Number.isFinite(rawTake) && rawTake > 0
      ? Math.min(Math.trunc(rawTake), MAX_USERS_PAGE_SIZE)
      : DEFAULT_USERS_PAGE_SIZE;
  return { skip, take };
}

@Injectable()
export class UsersRepository {
  constructor(private readonly prismaService: PrismaService) {}

  // Acceso al modelo User SIEMPRE vía `.x` (cliente con filtrado de borrado
  // automático). Las lecturas excluyen borrados salvo `withDeleted(...)`.
  private get users() {
    return this.prismaService.x.user;
  }

  async createUser(createUserDto: CreateUserDto) {
    return await this.users.create({
      data: createUserDto,
      select: mutationUserSelect,
    });
  }

  /** Listado paginado y proyectado (nunca devuelve la tabla completa ni el hash). */
  async getAllUsers(options?: { skip?: number; take?: number }) {
    const { skip, take } = normalizePagination(options);
    const [items, total] = await Promise.all([
      this.users.findMany({
        skip,
        take,
        orderBy: { createdAt: 'desc' as const },
        select: publicUserSelect,
      }),
      this.users.count(),
    ]);
    return { items, total, skip, take };
  }

  /** Variante pública: sin `passwordHash` ni campos de bloqueo. */
  async findByEmail(email: string) {
    return await this.users.findFirst({
      where: { email },
      select: publicUserSelect,
    });
  }

  /**
   * Variante con credenciales. USO EXCLUSIVO de la validación de login y del
   * cambio de contraseña; su resultado no se serializa nunca hacia el cliente.
   */
  async findByEmailForCredentials(email: string) {
    return await this.users.findFirst({
      where: { email },
      select: credentialsUserSelect,
    });
  }

  async findById(id: number) {
    if (!id || isNaN(id)) return null;
    return await this.users.findFirst({
      where: { id },
      select: publicUserSelect,
    });
  }

  /** Igual que `findById` pero con el hash: solo para cambio de contraseña. */
  async findByIdForCredentials(id: number) {
    if (!id || isNaN(id)) return null;
    return await this.users.findFirst({
      where: { id },
      select: credentialsUserSelect,
    });
  }

  /**
   * Contexto mínimo de autorización usado por la estrategia JWT en cada
   * petición: si devuelve `null` el usuario no existe o está borrado.
   */
  async findAuthContextById(id: number) {
    if (!id || isNaN(id)) return null;
    return await this.users.findFirst({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        lockedUntil: true,
      },
    });
  }

  /** Comprueba si un email existe, incluidos los borrados lógicamente. */
  async existsByEmailIncludingDeleted(email: string): Promise<boolean> {
    const found = await this.users.findFirst(
      withDeleted({ where: { email }, select: { id: true } }),
    );
    return !!found;
  }

  async updateUser(id: number, data: UpdateUserDto) {
    return await this.users.update({
      where: { id },
      data,
      select: mutationUserSelect,
    });
  }

  /**
   * Borrado lógico (etapa 1: papelera). Self-service desde la propia cuenta:
   * si no se pasa actor, el responsable es el propio usuario.
   */
  async deleteUser(id: number, actorId?: number, reason?: string) {
    return await this.users.update({
      where: { id },
      data: buildTrashData({ actorId: actorId ?? id, reason }),
      select: mutationUserSelect,
    });
  }

  async reactivateUser(id: number) {
    return await this.users.update({
      where: { id },
      data: buildRestoreData(),
      select: mutationUserSelect,
    });
  }

  /** Busca incluyendo borrados (para reactivar cuentas en el re-registro). */
  async findByEmailWithDeletion(email: string) {
    return await this.users.findFirst(
      withDeleted({
        where: { email },
        include: { emailVerifications: true },
      }),
    );
  }

  async updateUsernameAndEmail(
    id: number,
    username: string,
    email: string,
    name: string,
  ) {
    return await this.users.update({
      where: { id },
      data: { username, name, email },
      select: mutationUserSelect,
    });
  }

  async updatePassword(id: number, passwordHash: string) {
    return await this.users.update({
      where: { id },
      data: { passwordHash },
      select: { id: true },
    });
  }

  async isEmailVerified(email: string): Promise<boolean> {
    const user = await this.users.findFirst({
      where: { email },
      select: { isEmailVerified: true },
    });
    return !!user?.isEmailVerified;
  }

  // ---- Bloqueo de cuenta por intentos fallidos (hardening) ----

  async registerFailedLogin(
    id: number,
    maxAttempts: number,
    lockMs: number,
  ): Promise<void> {
    const user = await this.users.findFirst({
      where: { id },
      select: { failedLoginAttempts: true },
    });
    const attempts = (user?.failedLoginAttempts ?? 0) + 1;
    const shouldLock = attempts >= maxAttempts;
    await this.prismaService.x.user.update({
      where: { id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : attempts,
        lockedUntil: shouldLock ? new Date(Date.now() + lockMs) : undefined,
      },
    });
  }

  async resetLoginLock(id: number): Promise<void> {
    await this.prismaService.x.user.update({
      where: { id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  // ---- Verificación de email ----

  async createEmailVerificationCode(
    userId: number,
    code: string,
    expiresAt: Date,
  ) {
    return await this.prismaService.emailVerificationCode.create({
      data: { userId, code, expiresAt },
    });
  }

  /** Último código activo (no usado y no expirado) del usuario. */
  async findLatestActiveVerificationCode(userId: number) {
    return await this.prismaService.emailVerificationCode.findFirst({
      where: {
        userId,
        used: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findValidEmailVerificationCode(userId: number, code: string) {
    return await this.prismaService.emailVerificationCode.findFirst({
      where: {
        userId,
        code,
        used: false,
        expiresAt: { gt: new Date() },
      },
    });
  }

  async incrementVerificationAttempts(id: number) {
    return await this.prismaService.emailVerificationCode.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  }

  async markEmailVerificationCodeAsUsed(id: number) {
    return await this.prismaService.emailVerificationCode.update({
      where: { id },
      data: { used: true },
    });
  }

  async searchUsers(query: string, options?: { skip?: number; take?: number }) {
    const { skip, take } = normalizePagination(options);
    return await this.users.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { email: { contains: query, mode: 'insensitive' } },
          { username: { contains: query, mode: 'insensitive' } },
        ],
      },
      skip,
      take,
      orderBy: { createdAt: 'desc' as const },
      select: publicUserSelect,
    });
  }

  /**
   * Revoca todos los refresh tokens activos del usuario. Vive aquí (y no en
   * `auth`) para que el cambio de contraseña pueda cerrar todas las sesiones
   * sin crear una dependencia circular users ↔ auth.
   */
  async revokeAllRefreshTokens(userId: number): Promise<void> {
    await this.prismaService.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }
}
