/**
 * Operaciones sobre la PROPIA cuenta.
 *
 * MIGRACIÓN DE CONTRATO (backend refactorizado): el id ya nunca viaja en la
 * URL para acciones propias — el backend lo resuelve del JWT. Las rutas por
 * `:id` siguen existiendo pero exigen rol ROOT (eran el IDOR original).
 *
 *   PATCH  /users/:id/username-email  ->  PATCH  /users/me
 *   PATCH  /users/:id/password        ->  PATCH  /users/me/password
 *   DELETE /users/:id                 ->  DELETE /users/me
 */
import { ApiError } from '@/common/api/ApiError';
import { getCurrentUser, type CurrentUser } from '@/common/api/current-user.api';
import { httpClient } from '@/common/api/HttpClient';
import { validatePasswordChange } from '@/common/api/password-policy';
import type { Client } from '@/modules/auth/types/client.types';

export type { Client };

/** `GET /users/me` (validado y adaptado). */
export async function getCurrentUserMe(): Promise<Client> {
  return getCurrentUser();
}

export type OwnProfilePatch = {
  username?: string;
  name?: string;
  email?: string;
};

/**
 * `PATCH /users/me`. Todos los campos son opcionales: se envían solo los que
 * traen valor (el DTO del backend rechaza campos extra con 400).
 *
 * Errores esperables: 409 si el email o el username ya existen (antes era 500).
 */
export async function patchOwnProfile(body: OwnProfilePatch): Promise<CurrentUser> {
  const payload: OwnProfilePatch = {};
  if (body.username !== undefined) payload.username = body.username;
  if (body.name !== undefined) payload.name = body.name;
  if (body.email !== undefined) payload.email = body.email;

  return httpClient.patch<CurrentUser>('/users/me', payload);
}

/**
 * `PATCH /users/me/password`. Rate limit: 5 intentos / 5 min (429 al superarlo).
 * La política de fortaleza se valida antes de salir a red para no gastar cuota.
 */
export async function patchOwnPassword(body: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<void> {
  const invalid = validatePasswordChange(body);
  if (invalid) {
    throw new ApiError({ statusCode: 400, error: 'Bad Request', message: invalid });
  }
  await httpClient.patch('/users/me/password', body);
}

/** `DELETE /users/me` (baja lógica de la propia cuenta). */
export async function deleteOwnAccount(): Promise<void> {
  await httpClient.delete('/users/me');
}

/**
 * @deprecated Usa `patchOwnProfile`. El `userId` se ignora: el backend resuelve
 * la identidad desde el JWT.
 */
export async function patchUserUsernameEmail(
  _userId: number | undefined,
  body: { username: string; name: string; email: string },
): Promise<void> {
  await patchOwnProfile(body);
}

/** @deprecated Usa `patchOwnPassword`. El `userId` se ignora. */
export async function patchUserPassword(
  _userId: number | undefined,
  body: { currentPassword: string; newPassword: string; confirmNewPassword: string },
): Promise<void> {
  await patchOwnPassword(body);
}

/** @deprecated Usa `deleteOwnAccount`. El `userId` se ignora. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- firma conservada por compatibilidad
export async function deleteUserAccount(_userId?: number): Promise<void> {
  await deleteOwnAccount();
}
