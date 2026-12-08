import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { looksLikeBcryptHash } from '../../../common/domain/password-policy';
import { CreateUserDto } from '../../users/contracts/create-user.dto';
import { UpdateUserDto } from '../../users/contracts/update-user.dto';
import {
  isOptionalRoleInvalid,
  isPrimaryRootEmailChangeForbidden,
  isPrimaryRootProtectedDelete,
  isPrimaryRootRoleChangeForbidden,
} from '../domain/root-user.policy';
import { ROOT_VALID_ROLES } from '../domain/root-roles';
import { RootRepository } from '../infrastructure/root.repository';
import { RootNotificationsIntegration } from '../integrations/notifications.integration';
import { UsersIntegration } from '../integrations/users.integration';
import { RootActor, RootAuditService } from './root.audit.service';
import { getPrimaryRootEmail } from './root.primary.policy';

export interface GetAllUsersOptions {
  page?: number;
  limit?: number;
  role?: string;
  search?: string;
  includeDeleted?: boolean;
}

export interface GetAllUsersByEmailOptions {
  page?: number;
  limit?: number;
  includeDeleted?: boolean;
}

/** Tamaño de página por defecto y tope del listado ROOT. */
const DEFAULT_ROOT_PAGE_SIZE = 10;
const MAX_ROOT_PAGE_SIZE = 100;

/**
 * Normaliza los enteros de paginación. Como el panel llega por query string sin
 * validación (`Number('abc')` → `NaN`), un valor no finito, 0 o negativo debe
 * volver al default en lugar de producir un `skip`/`take` inválido para Prisma.
 */
function normalizePage(value: number | undefined): number {
  return Number.isFinite(value) && (value as number) >= 1
    ? Math.trunc(value as number)
    : 1;
}

function normalizeLimit(value: number | undefined): number {
  if (!Number.isFinite(value) || (value as number) < 1) {
    return DEFAULT_ROOT_PAGE_SIZE;
  }
  return Math.min(Math.trunc(value as number), MAX_ROOT_PAGE_SIZE);
}

/**
 * Gestión de usuarios del panel ROOT (crear, listar, actualizar, papelera,
 * restaurar). Extraído de `root.service.ts` (R-19); la purga definitiva vive
 * en `root.purge.usecase.ts`, passwords/roles en `root.password.usecase.ts` y
 * la exportación en `root.export.usecase.ts`.
 */
@Injectable()
export class RootUsersUsecase {
  constructor(
    private readonly usersIntegration: UsersIntegration,
    private readonly rootRepository: RootRepository,
    private readonly audit: RootAuditService,
    private readonly notifications: RootNotificationsIntegration,
  ) {}

  async createUser(createUserDto: CreateUserDto, actor?: RootActor) {
    if (isOptionalRoleInvalid(createUserDto.role, ROOT_VALID_ROLES)) {
      throw new BadRequestException('Rol inválido');
    }

    // Solo una contraseña en claro se puede mandar por correo; un hash no.
    const temporaryPassword =
      createUserDto.passwordHash && !looksLikeBcryptHash(createUserDto.passwordHash)
        ? createUserDto.passwordHash
        : null;
    if (
      createUserDto.passwordHash &&
      !looksLikeBcryptHash(createUserDto.passwordHash)
    ) {
      const hashedPassword = await bcrypt.hash(createUserDto.passwordHash, 12);
      createUserDto.passwordHash = hashedPassword;
    }

    const created = await this.usersIntegration.createUser(createUserDto);

    this.audit.audit(actor, {
      action: 'root.users.create',
      level: 'WARNING',
      message: `ROOT creó el usuario ${createUserDto.email}`,
      context: {
        targetEmail: createUserDto.email,
        role: createUserDto.role ?? null,
      },
    });

    const accessEmailSent = temporaryPassword
      ? await this.notifications.sendAccessInvitation({
          to: createUserDto.email,
          name: createUserDto.name,
          temporaryPassword,
        })
      : false;

    return { ...created, accessEmailSent };
  }

  async getAllUsers(options: GetAllUsersOptions = {}) {
    const { role, search, includeDeleted = false } = options;
    const page = normalizePage(options.page);
    const limit = normalizeLimit(options.limit);
    const skip = (page - 1) * limit;

    // Listado y total en la misma transacción: paginación coherente.
    const { users, total } = await this.rootRepository.findAllUsersWithCount({
      skip,
      take: limit,
      role,
      search,
      includeDeleted,
    });

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getAllUsersByEmail(
    email: string,
    options: GetAllUsersByEmailOptions = {},
  ) {
    const { includeDeleted = false } = options;
    const page = normalizePage(options.page);
    const limit = normalizeLimit(options.limit);
    const skip = (page - 1) * limit;

    const { users, total } = await this.rootRepository.findAllByEmailWithCount(
      email,
      {
        skip,
        take: limit,
        includeDeleted,
      },
    );

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getUserById(id: number, includeDeleted: boolean = false) {
    const user = await this.rootRepository.findUserById(id, includeDeleted);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return user;
  }

  async updateUser(
    id: number,
    updateUserDto: UpdateUserDto,
    actor?: RootActor,
  ) {
    const user = await this.rootRepository.findUserById(id);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (isOptionalRoleInvalid(updateUserDto.role, ROOT_VALID_ROLES)) {
      throw new BadRequestException('Rol inválido');
    }

    // `UpdateUserDto` acepta `role` y `email`, así que este endpoint permitía
    // degradar o desvincular al ROOT principal saltándose `changeUserRole`,
    // que sí comprobaba la política. Se aplican aquí las mismas protecciones.
    if (
      updateUserDto.role &&
      isPrimaryRootRoleChangeForbidden(
        user,
        getPrimaryRootEmail(),
        updateUserDto.role,
      )
    ) {
      this.audit.auditDenied(actor, {
        action: 'root.users.update',
        message: 'Intento de cambiar el rol del usuario ROOT principal',
        context: { targetUserId: id, requestedRole: updateUserDto.role },
      });
      throw new ForbiddenException(
        'No se puede cambiar el rol del usuario ROOT principal',
      );
    }

    if (
      isPrimaryRootEmailChangeForbidden(
        user,
        getPrimaryRootEmail(),
        updateUserDto.email,
      )
    ) {
      this.audit.auditDenied(actor, {
        action: 'root.users.update',
        message: 'Intento de cambiar el email del usuario ROOT principal',
        context: { targetUserId: id },
      });
      throw new ForbiddenException(
        'No se puede cambiar el email del usuario ROOT principal',
      );
    }

    if (
      updateUserDto.passwordHash &&
      !looksLikeBcryptHash(updateUserDto.passwordHash)
    ) {
      const hashedPassword = await bcrypt.hash(updateUserDto.passwordHash, 12);
      updateUserDto.passwordHash = hashedPassword;
    }

    const updated = await this.usersIntegration.updateUser(id, updateUserDto);

    this.audit.audit(actor, {
      action: 'root.users.update',
      level: 'WARNING',
      message: `ROOT actualizó el usuario ${id}`,
      context: {
        targetUserId: id,
        // Solo los NOMBRES de los campos tocados: nunca los valores (hay
        // contraseñas y datos personales en el DTO).
        changedFields: Object.keys(updateUserDto),
      },
    });

    return updated;
  }

  /** Etapa 1: enviar a la papelera (borrado lógico recuperable). */
  async deleteUser(
    id: number,
    actorId?: number,
    reason?: string,
    actor?: RootActor,
  ) {
    const user = await this.rootRepository.findUserById(id, true);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (isPrimaryRootProtectedDelete(user, getPrimaryRootEmail())) {
      this.audit.auditDenied(actor ?? { id: actorId }, {
        action: 'root.users.delete',
        message: 'Intento de eliminar el usuario ROOT principal',
        context: { targetUserId: id },
      });
      throw new ForbiddenException(
        'No se puede eliminar el usuario ROOT principal',
      );
    }

    if (user.isDeleted) {
      throw new BadRequestException('El usuario ya está en la papelera');
    }

    const result = await this.rootRepository.moveUserToTrash(
      id,
      actorId,
      reason,
    );

    this.audit.audit(actor ?? { id: actorId }, {
      action: 'root.users.delete',
      level: 'WARNING',
      message: `ROOT envió a la papelera el usuario ${id}`,
      context: { targetUserId: id, reason: reason ?? null },
    });

    return result;
  }

  async restoreUser(id: number, actor?: RootActor) {
    const user = await this.rootRepository.findUserById(id, true);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    if (!user.isDeleted) {
      throw new BadRequestException('El usuario no está eliminado');
    }

    const result = await this.rootRepository.restoreUser(id);

    this.audit.audit(actor, {
      action: 'root.users.restore',
      level: 'WARNING',
      message: `ROOT restauró el usuario ${id}`,
      context: { targetUserId: id, previousStage: user.deletionStage },
    });

    return result;
  }
}
