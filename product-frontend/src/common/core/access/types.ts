/**
 * Tipos del sistema de control de acceso basado en roles (RBAC).
 *
 * ESTE ES EL ÚNICO SITIO donde se declaran los roles y los planes. Cualquier
 * módulo que necesite el tipo debe reexportarlo desde aquí (ver
 * `modules/root/types/root.types.ts`), nunca redeclararlo.
 *
 * `USER_ROLES` y `USER_PLANS` deben mantenerse idénticos a los enums `UserRole`
 * y `UserPlan` del esquema de Prisma del backend (mismos valores y mismo orden).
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

export type PanelRole = (typeof USER_ROLES)[number];

/** Enum `UserPlan` del backend (valores en minúscula, tal cual se persisten). */
export const USER_PLANS = ['free', 'pro_monthly', 'pro_semestral', 'pro_anual'] as const;

export type UserPlan = (typeof USER_PLANS)[number];

export type PanelId = 'root' | 'admin' | 'manager' | 'auditor';

export interface PanelConfig {
  id: PanelId;
  path: string;
  name: string;
  description: string;
  allowedRoles: PanelRole[];
}

/**
 * Usuario devuelto por `GET /users/me`.
 *
 * El backend ya NO expone `passwordHash`, `emailToken`, `failedLoginAttempts`,
 * `lockedUntil` ni `isDeleted`; no los declares aquí ni los esperes.
 *
 * `role` es `null` cuando el backend envía un valor que este front no conoce.
 * Es deliberado: un rol desconocido NO debe degradarse a otro rol (fail-closed).
 */
export interface CurrentUser {
  id: number;
  uuid?: string;
  email: string;
  username?: string;
  name: string;
  role: PanelRole | null;
  plan?: UserPlan;
  isEmailVerified: boolean;
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

/** Type guard sobre `USER_ROLES`. No normaliza: usa `normalizePanelRole`. */
export function isPanelRole(value: unknown): value is PanelRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/** Type guard sobre `USER_PLANS`. */
export function isUserPlan(value: unknown): value is UserPlan {
  return typeof value === 'string' && (USER_PLANS as readonly string[]).includes(value);
}
