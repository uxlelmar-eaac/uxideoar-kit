import { Injectable } from '@nestjs/common';
import { ChangePasswordDto } from '../../users/contracts/change-password.dto';
import { CreateUserDto } from '../../users/contracts/create-user.dto';
import { UpdateUserDto } from '../../users/contracts/update-user.dto';
import { RootRepository } from '../infrastructure/root.repository';
import type { RootActor } from './root.audit.service';
import { RootExportUsecase } from './root.export.usecase';
import type { ExportUsersOptions } from './root.export.usecase';
import { RootPasswordUsecase } from './root.password.usecase';
import { RootPurgeUsecase } from './root.purge.usecase';
import { RootUsersUsecase } from './root.users.usecase';
import type {
  GetAllUsersByEmailOptions,
  GetAllUsersOptions,
} from './root.users.usecase';

export type { RootActor } from './root.audit.service';
export { USERS_EXPORT_PAGE_SIZE } from './root.export.usecase';

/**
 * Fachada del panel ROOT.
 *
 * R-19: la lógica vive en los casos de uso (`root.users/purge/password/export`)
 * y la auditoría en `root.audit.service.ts`; aquí solo delegación para
 * preservar el contrato público que consume `root.controller.ts`.
 */
@Injectable()
export class RootService {
  constructor(
    private readonly usersUsecase: RootUsersUsecase,
    private readonly purgeUsecase: RootPurgeUsecase,
    private readonly passwordUsecase: RootPasswordUsecase,
    private readonly exportUsecase: RootExportUsecase,
    private readonly rootRepository: RootRepository,
  ) {}

  async createUser(createUserDto: CreateUserDto, actor?: RootActor) {
    return this.usersUsecase.createUser(createUserDto, actor);
  }

  async getAllUsers(options: GetAllUsersOptions = {}) {
    return this.usersUsecase.getAllUsers(options);
  }

  async getAllUsersByEmail(
    email: string,
    options: GetAllUsersByEmailOptions = {},
  ) {
    return this.usersUsecase.getAllUsersByEmail(email, options);
  }

  async getUserById(id: number, includeDeleted: boolean = false) {
    return this.usersUsecase.getUserById(id, includeDeleted);
  }

  async updateUser(
    id: number,
    updateUserDto: UpdateUserDto,
    actor?: RootActor,
  ) {
    return this.usersUsecase.updateUser(id, updateUserDto, actor);
  }

  /** Etapa 1: enviar a la papelera (borrado lógico recuperable). */
  async deleteUser(
    id: number,
    actorId?: number,
    reason?: string,
    actor?: RootActor,
  ) {
    return this.usersUsecase.deleteUser(id, actorId, reason, actor);
  }

  /** Etapa 2: marcar para purga definitiva (debe estar en la papelera). */
  async markUserForPurge(
    id: number,
    actorId?: number,
    reason?: string,
    actor?: RootActor,
  ) {
    return this.purgeUsecase.markUserForPurge(id, actorId, reason, actor);
  }

  /** Purga física definitiva. Solo si el usuario está marcado para purga. */
  async purgeUser(id: number, actor?: RootActor) {
    return this.purgeUsecase.purgeUser(id, actor);
  }

  async changeUserPassword(
    id: number,
    changePasswordDto: ChangePasswordDto,
    actor?: RootActor,
  ) {
    return this.passwordUsecase.changeUserPassword(
      id,
      changePasswordDto,
      actor,
    );
  }

  async changeUserRole(id: number, role: string, actor?: RootActor) {
    return this.passwordUsecase.changeUserRole(id, role, actor);
  }

  async getDashboard() {
    const stats = await this.rootRepository.getPlatformStats();
    return {
      stats,
      message: 'Dashboard de plataforma',
    };
  }

  async getStats() {
    return await this.rootRepository.getPlatformStats();
  }

  async restoreUser(id: number, actor?: RootActor) {
    return this.usersUsecase.restoreUser(id, actor);
  }

  /**
   * Exportación de usuarios (dato personal en masa: siempre auditada).
   *
   * Respuesta paginada y explícita: `pagination.truncated` indica si quedan
   * más filas y `pagination.nextPage` cómo obtenerlas.
   */
  async exportUsers(options: ExportUsersOptions = {}, actor?: RootActor) {
    return this.exportUsecase.exportUsers(options, actor);
  }
}
