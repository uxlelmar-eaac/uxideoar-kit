/**
 * Tipos del panel ROOT, alineados con el backend.
 */
import type { PanelRole, UserPlan } from '@/common/core/access/types';

/**
 * Roles del panel ROOT.
 *
 * NO es una lista propia: reexporta la definición canónica de
 * `common/core/access/types.ts`. La copia anterior tenía 10 valores y le
 * faltaba `LOG_MANAGER`, así que el select de "cambiar rol" no podía asignar
 * ese rol y cualquier usuario con él se pintaba como valor inesperado.
 */
export type RootRole = PanelRole;
export { USER_ROLES as ROOT_ROLES } from '@/common/core/access/types';

/** Planes de suscripción (enum `UserPlan` de Prisma). */
export type RootPlan = UserPlan;
export { USER_PLANS as ROOT_PLANS } from '@/common/core/access/types';

export interface RootUser {
  id: number;
  uuid: string;
  email: string;
  username?: string;
  name?: string;
  role: RootRole | string;
  plan?: RootPlan | string;
  isEmailVerified: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt?: string;
  lastLoginAt?: string;
  deleteReason?: string;
  /** Etapa del borrado lógico: `TRASHED` se puede restaurar; `PENDING_PURGE` ya no. */
  deletionStage?: 'NONE' | 'TRASHED' | 'PENDING_PURGE';
}

export interface RootUsersParams {
  page?: number;
  limit?: number;
  role?: string;
  search?: string;
  includeDeleted?: boolean;
}

export interface RootPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface RootUsersResponse {
  users: RootUser[];
  pagination: RootPagination;
}

export interface RootUserStats {
  total: number;
  active: number;
  deleted: number;
  verified: number;
  unverified: number;
}

export interface RootDashboardStats {
  users: number;
}

export interface RootDashboardResponse {
  stats: RootDashboardStats;
  message: string;
}

export interface RootStatsResponse {
  users: number;
}
