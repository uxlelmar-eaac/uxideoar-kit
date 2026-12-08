import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { canHardPurge } from '../../../common/domain/soft-delete';
import { isPrimaryRootProtectedDelete } from '../domain/root-user.policy';
import { RootRepository } from '../infrastructure/root.repository';
import { RootActor, RootAuditService } from './root.audit.service';
import { getPrimaryRootEmail } from './root.primary.policy';

/**
 * Purga definitiva del panel ROOT (etapa 2 y purga física).
 *
 * Extraído de `root.service.ts` (R-19). Solo opera sobre usuarios que ya
 * están en la papelera (`TRASHED`); la purga es irreversible y su rastro se
 * escribe con `emitAndWait` para que exista antes de responder.
 */
@Injectable()
export class RootPurgeUsecase {
  constructor(
    private readonly rootRepository: RootRepository,
    private readonly audit: RootAuditService,
  ) {}

  /** Etapa 2: marcar para purga definitiva (debe estar en la papelera). */
  async markUserForPurge(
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
        action: 'root.users.purge-request',
        message: 'Intento de marcar para purga el usuario ROOT principal',
        context: { targetUserId: id },
      });
      throw new ForbiddenException(
        'No se puede purgar el usuario ROOT principal',
      );
    }

    if (user.deletionStage !== 'TRASHED') {
      throw new BadRequestException(
        'Solo se puede marcar para purga un usuario que esté en la papelera',
      );
    }

    const result = await this.rootRepository.markUserForPurge(
      id,
      actorId,
      reason,
    );

    this.audit.audit(actor ?? { id: actorId }, {
      action: 'root.users.purge-request',
      level: 'WARNING',
      message: `ROOT marcó para purga definitiva el usuario ${id}`,
      context: { targetUserId: id, reason: reason ?? null },
    });

    return result;
  }

  /** Purga física definitiva. Solo si el usuario está marcado para purga. */
  async purgeUser(id: number, actor?: RootActor) {
    const user = await this.rootRepository.findUserById(id, true);

    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    if (isPrimaryRootProtectedDelete(user, getPrimaryRootEmail())) {
      this.audit.auditDenied(actor, {
        action: 'root.users.purge',
        message: 'Intento de purgar el usuario ROOT principal',
        context: { targetUserId: id },
      });
      throw new ForbiddenException(
        'No se puede purgar el usuario ROOT principal',
      );
    }

    if (!canHardPurge(user)) {
      throw new BadRequestException(
        'Solo se puede purgar un usuario marcado para purga definitiva',
      );
    }

    // La purga es irreversible: el rastro se escribe con `emitAndWait` para que
    // exista antes de devolver la respuesta, y con los datos del usuario
    // borrado (después ya no habrá forma de recuperarlos).
    await this.rootRepository.purgeUser(id);

    await this.audit.auditAndWait(actor, {
      action: 'root.users.purge',
      level: 'CRITICAL',
      message: `ROOT purgó definitivamente el usuario ${id}`,
      context: {
        targetUserId: id,
        targetEmail: user.email,
        targetRole: user.role,
      },
    });

    return { id, purged: true };
  }
}
