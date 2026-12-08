/**
 * Module access as the backend exposes it.
 *
 * The catalog lives on the server: this file only describes the shape and
 * calls the three routes. Nothing about which modules exist is duplicated here.
 */
import { httpClient } from '@/common/api/HttpClient';

export type ModuleAccessLevel = 'NONE' | 'USER' | 'ADMIN';

export const MODULE_ACCESS_LEVELS: readonly ModuleAccessLevel[] = ['NONE', 'USER', 'ADMIN'];

export const MODULE_ACCESS_LABEL: Record<ModuleAccessLevel, string> = {
  NONE: 'Sin acceso',
  USER: 'Puede usarlo',
  ADMIN: 'Administra',
};

export interface ModuleAccessEntry {
  id: string;
  name: string;
  description: string;
  delegable: boolean;
  level: ModuleAccessLevel;
}

export interface ModuleGrant {
  moduleId: string;
  level: ModuleAccessLevel;
}

export interface UserAccessView {
  userId: number;
  modules: ModuleAccessEntry[];
  explicitGrants: ModuleGrant[];
}

export const getMyModules = (): Promise<ModuleAccessEntry[]> =>
  httpClient.get<ModuleAccessEntry[]>('/access/modules');

export const getUserAccess = (userId: number): Promise<UserAccessView> =>
  httpClient.get<UserAccessView>(`/access/users/${userId}`);

export const setUserAccess = (
  userId: number,
  grants: readonly ModuleGrant[],
): Promise<UserAccessView> =>
  httpClient.put<UserAccessView>(`/access/users/${userId}`, { grants });
