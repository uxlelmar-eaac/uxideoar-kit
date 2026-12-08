import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ChangePasswordDto } from '../../users/contracts/change-password.dto';
import { isRequiredRoleInvalid } from '../domain/root-user.policy';
import { isPrimaryRootRoleChangeForbidden } from '../domain/root-user.policy';
import { ROOT_VALID_ROLES } from '../domain/root-roles';
import { RootRepository } from '../infrastructure/root.repository';
import { UsersIntegration } from '../integrations/users.integration';
import { UserRole } from '../../auth/domain/user-role.type';
import { RootActor, RootAuditService } from './root.audit.service';
import { getPrimaryRootEmail } from './root.primary.policy';

/**
 * Contraseñas y roles del panel ROOT.
 *
 * Extraído de `root.service.ts` (R-19). El cambio de contraseña de un ROOT se
 * resuelve localmente (hash directo); el resto delega en `users` vía
 * `UsersIntegration`, única frontera entre módulos.
 */
@Injectable()
export class RootPasswordUsecase {
  constructor(
    private readonly usersIntegration: UsersIntegration,
    private readonly rootRepository: RootRepository,
    private readonly audit: RootAuditService,
  ) {}

  async changeUserPassword(
    id: number,
    changePasswordDto: ChangePasswordDto,
    actor?: RootActor,
  ) {
    const user = await this.rootRepository.findUserById(id);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (user.role === 'ROOT') {
      const { newPassword, confirmNewPassword } = changePasswordDto;

      if (newPassword !== confirmNewPassword) {
        throw new BadRequestException('Las nuevas contraseñas no coinciden');
      }

      const newHash = await bcrypt.hash(newPassword, 12);
      await this.rootRepository.updateUserPassword(id, newHash);

      this.audit.audit(actor, {
        action: 'root.users.change-password',
        level: 'CRITICAL',
        message: `ROOT cambió la contraseña del usuario ROOT ${id}`,
        context: { targetUserId: id },
      });

      return { id, passwordChanged: true };
    }

    const result = await this.usersIntegration.updatePassword(
      id,
      changePasswordDto,
    );

    this.audit.audit(actor, {
      action: 'root.users.change-password',
      level: 'WARNING',
      message: `ROOT cambió la contraseña del usuario ${id}`,
      context: { targetUserId: id },
    });

    return result;
  }

  async changeUserRole(id: number, role: string, actor?: RootActor) {
    if (isRequiredRoleInvalid(role, ROOT_VALID_ROLES)) {
      throw new BadRequestException('Rol inválido');
    }

    const user = await this.rootRepository.findUserById(id);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (isPrimaryRootRoleChangeForbidden(user, getPrimaryRootEmail(), role)) {
      this.audit.auditDenied(actor, {
        action: 'root.users.change-role',
        message: 'Intento de cambiar el rol del usuario ROOT principal',
        context: { targetUserId: id, requestedRole: role },
      });
      throw new ForbiddenException(
        'No se puede cambiar el rol del usuario ROOT principal',
      );
    }

    const previousRole = user.role;
    const updatedUser = await this.rootRepository.changeUserRole(
      id,
      role as UserRole,
    );

    this.audit.audit(actor, {
      action: 'root.users.change-role',
      // Escalar a ROOT/ADMIN es el evento más sensible del panel.
      level: role === 'ROOT' || role === 'ADMIN' ? 'CRITICAL' : 'WARNING',
      message: `ROOT cambió el rol del usuario ${id}: ${previousRole} -> ${role}`,
      context: { targetUserId: id, previousRole, newRole: role },
    });

    return {
      message: 'Rol actualizado exitosamente',
      user: updatedUser,
    };
  }
}
