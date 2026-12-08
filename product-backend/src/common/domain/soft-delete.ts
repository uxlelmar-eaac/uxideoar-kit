import { Prisma } from '@prisma/client';

/**
 * Reglas de dominio del borrado lógico en 2 etapas:
 *
 *   NONE ──softDelete──▶ TRASHED ──markForPurge──▶ PENDING_PURGE ──purge──▶ (borrado físico)
 *     ▲                     │                            │
 *     └──────── restore ────┴────────────────────────────┘
 *
 * - TRASHED: papelera. El usuario está oculto pero es 100% recuperable.
 * - PENDING_PURGE: marcado para eliminación definitiva. Sigue siendo recuperable
 *   hasta que un ROOT (o un job de retención) ejecute la purga física.
 */

export type DeletionStageValue = 'NONE' | 'TRASHED' | 'PENDING_PURGE';

export interface SoftDeleteActor {
  /** Id del usuario que ejecuta la acción (para auditoría: deletedBy / purgeRequestedBy). */
  actorId?: number | null;
  reason?: string | null;
}

/** Datos para mover un usuario a la papelera (etapa 1). */
export function buildTrashData(
  actor: SoftDeleteActor = {},
): Prisma.UserUpdateInput {
  return {
    isDeleted: true,
    deletionStage: 'TRASHED',
    deletedAt: new Date(),
    deletedBy: actor.actorId ?? null,
    deleteReason: actor.reason ?? null,
    // Por seguridad, una cuenta en papelera no debe seguir verificada.
    isEmailVerified: false,
  };
}

/** Datos para marcar un usuario para purga definitiva (etapa 2). */
export function buildPendingPurgeData(
  actor: SoftDeleteActor = {},
): Prisma.UserUpdateInput {
  return {
    isDeleted: true,
    deletionStage: 'PENDING_PURGE',
    purgeRequestedAt: new Date(),
    purgeRequestedBy: actor.actorId ?? null,
    ...(actor.reason ? { deleteReason: actor.reason } : {}),
  };
}

/** Datos para restaurar un usuario desde cualquier etapa de borrado. */
export function buildRestoreData(): Prisma.UserUpdateInput {
  return {
    isDeleted: false,
    deletionStage: 'NONE',
    deletedAt: null,
    deletedBy: null,
    deleteReason: null,
    purgeRequestedAt: null,
    purgeRequestedBy: null,
  };
}

export function isTrashed(user: {
  deletionStage: DeletionStageValue;
}): boolean {
  return user.deletionStage === 'TRASHED';
}

export function isPendingPurge(user: {
  deletionStage: DeletionStageValue;
}): boolean {
  return user.deletionStage === 'PENDING_PURGE';
}

/** Solo se permite la purga física si el usuario ya está marcado para purga. */
export function canHardPurge(user: {
  deletionStage: DeletionStageValue;
}): boolean {
  return user.deletionStage === 'PENDING_PURGE';
}
