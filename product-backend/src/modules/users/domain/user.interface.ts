import { UserRole } from '../../auth/domain/user-role.type';
import { DeletionStageValue } from '../../../common/domain/soft-delete';

export interface User {
  id: number;
  uuid: string;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
  deletionStage: DeletionStageValue;
  deletedAt: Date | null;
  deletedBy: number | null;
  deleteReason: string | null;
  purgeRequestedAt: Date | null;
  purgeRequestedBy: number | null;
  email: string;
  username: string | null;
  passwordHash: string | null;
  lastLoginAt: Date | null;
  isEmailVerified: boolean;
  role: UserRole;
  plan: string | null;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

/**
 * Usuario mínimo para abrir sesión. `LoginSessionUseCase` y
 * `toPublicSessionUser` solo consumen estos 8 campos: las proyecciones
 * `publicUserSelect` los incluyen todos sin exponer material sensible
 * (`passwordHash`, borrado lógico…).
 */
export type LoginSessionUser = Pick<
  User,
  | 'id'
  | 'uuid'
  | 'username'
  | 'email'
  | 'role'
  | 'isEmailVerified'
  | 'createdAt'
  | 'updatedAt'
>;
