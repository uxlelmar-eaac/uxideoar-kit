import { USER_ROLES, type UserRole } from '../../auth/domain/user-role.type';

/**
 * Roles que el panel ROOT puede asignar.
 *
 * Deriva de la fuente única `USER_ROLES` para no mantener otra lista paralela
 * que pueda divergir del enum de Prisma.
 */
export const ROOT_VALID_ROLES: UserRole[] = [...USER_ROLES];
