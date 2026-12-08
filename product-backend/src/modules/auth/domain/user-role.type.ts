/**
 * Roles del sistema — FUENTE ÚNICA en el backend.
 *
 * El orden y los valores son IDÉNTICOS al enum `UserRole` de Prisma
 * (`prisma/schema.prisma`) y a `USER_ROLES` del frontend
 * (`uxideoar-frontend/src/common/core/access/types.ts`). Los DTOs y las
 * políticas deben derivar de esta constante, no volver a listar los roles.
 */
export const USER_ROLES = [
  'ROOT',
  'ADMIN',
  'MODERATOR',
  'CLIENT',
  'GUEST',
  'MANAGER',
  'EDITOR',
  'VIEWER',
  'AUDITOR',
  'DEVELOPER',
  'LOG_MANAGER',
] as const;

export type UserRole = (typeof USER_ROLES)[number];
