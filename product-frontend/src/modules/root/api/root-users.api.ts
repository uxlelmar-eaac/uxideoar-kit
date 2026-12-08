/**
 * API de usuarios del panel ROOT.
 *
 * Estas funciones son transporte puro: NO invalidan caché. La invalidación es
 * responsabilidad de React Query y vive en `hooks/useRootUserMutations.ts`
 * (antes cada función llamaba a `invalidateAfterRootUsersMutation`, que vaciaba
 * la caché propia del HttpClient — una caché que ya no existe — y dejaba
 * intacta la de React Query, que es la que pinta la pantalla).
 */
import { httpClient, type HttpRequestOptions } from '@/common/api/HttpClient';
import type { RootUser, RootUsersParams, RootUsersResponse } from '../types/root.types';

function buildQuery(params: Record<string, string | number | boolean | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === false) continue;
    searchParams.append(key, String(value));
  }
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

export async function createUser(body: {
  email: string;
  role: string;
  username?: string;
  name?: string;
  passwordHash?: string;
  isEmailVerified?: boolean;
  plan?: string;
}): Promise<RootUser & { accessEmailSent?: boolean }> {
  return httpClient.post<RootUser & { accessEmailSent?: boolean }>('/root/users', body);
}

export async function getUsers(
  params: RootUsersParams = {},
  options?: HttpRequestOptions,
): Promise<RootUsersResponse> {
  const query = buildQuery({
    page: params.page,
    limit: params.limit,
    role: params.role,
    search: params.search,
    includeDeleted: params.includeDeleted,
  });
  return httpClient.get<RootUsersResponse>(`/root/users${query}`, options);
}

export async function getUsersByEmail(
  email: string,
  params?: { page?: number; limit?: number; includeDeleted?: boolean },
  options?: HttpRequestOptions,
): Promise<RootUsersResponse> {
  const query = buildQuery({
    page: params?.page,
    limit: params?.limit,
    includeDeleted: params?.includeDeleted,
  });
  return httpClient.get<RootUsersResponse>(
    `/root/users/email/${encodeURIComponent(email)}${query}`,
    options,
  );
}

export async function getUserById(
  userId: number,
  includeDeleted = false,
  options?: HttpRequestOptions,
): Promise<RootUser> {
  const query = buildQuery({ includeDeleted });
  return httpClient.get<RootUser>(`/root/users/${userId}${query}`, options);
}

export async function updateUser(
  userId: number,
  body: Partial<{
    email: string;
    username: string;
    name: string;
    isEmailVerified: boolean;
    plan: string;
    role: string;
    lastLoginAt: string;
  }>,
): Promise<RootUser> {
  return httpClient.patch<RootUser>(`/root/users/${userId}`, body);
}

export async function deleteUser(userId: number): Promise<void> {
  await httpClient.delete<void>(`/root/users/${userId}`);
}

/** Etapa 2: marca para purga definitiva un usuario que ya está en la papelera. */
export async function requestPurge(userId: number, reason?: string): Promise<RootUser> {
  return httpClient.post<RootUser>(`/root/users/${userId}/purge-request`, { reason });
}

/** Etapa 3: purga física. Irreversible y solo si la marca anterior existe. */
export async function purgeUser(userId: number): Promise<void> {
  await httpClient.delete<void>(`/root/users/${userId}/purge`);
}

/**
 * `PATCH /root/users/:id/password`. Rate limit: 5 / 5 min (429 al superarlo).
 * Cambiar la contraseña de un ROOT no exige la contraseña actual.
 */
export async function updatePassword(
  userId: number,
  body: {
    newPassword: string;
    confirmNewPassword: string;
    currentPassword?: string;
  },
  targetUserRole: string,
): Promise<{ message: string }> {
  const payload: Record<string, string> = {
    newPassword: body.newPassword,
    confirmNewPassword: body.confirmNewPassword,
  };
  if (targetUserRole !== 'ROOT' && body.currentPassword) {
    payload.currentPassword = body.currentPassword;
  }
  return httpClient.patch<{ message: string }>(`/root/users/${userId}/password`, payload);
}

export async function updateRole(userId: number, role: string): Promise<RootUser> {
  return httpClient.patch<RootUser>(`/root/users/${userId}/role`, { role });
}

export async function restoreUser(userId: number): Promise<RootUser> {
  return httpClient.post<RootUser>(`/root/users/${userId}/restore`, {});
}
