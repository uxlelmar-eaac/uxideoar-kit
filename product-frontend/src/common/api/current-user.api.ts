/**
 * Acceso ÚNICO a `GET /users/me`.
 *
 * Antes había cuatro rutas distintas al mismo endpoint (`PanelGuard`,
 * `useAllowedPanels`, `useManagerCurrentUser` y `users-me.api`), cada una con
 * su propio manejo de errores y su propia caché. Ahora todas pasan por aquí y
 * por el hook `common/hooks/useCurrentUser`.
 */
import { normalizePanelRole } from '../core/access/panelPermissions';
import { isUserPlan, type CurrentUser } from '../core/access/types';
import { ApiError } from './ApiError';
import { httpClient, type HttpRequestOptions } from './HttpClient';

export type { CurrentUser };

/** Lee un string no vacío; `undefined` si el campo no viene o no es texto. */
function optionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Valida y adapta la respuesta cruda de `/users/me` al tipo de vista.
 * No castea: si faltan los campos que la app da por seguros, lanza `ApiError`
 * (mejor un error explícito que un `undefined` propagándose por la UI).
 */
export function mapCurrentUser(raw: unknown): CurrentUser {
  if (typeof raw !== 'object' || raw === null) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /users/me no es un objeto.',
    });
  }

  const o = raw as Record<string, unknown>;

  const id = Number(o.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /users/me no trae un id de usuario válido.',
    });
  }

  const email = optionalString(o.email);
  if (!email) {
    throw new ApiError({
      statusCode: 502,
      error: 'Invalid Response',
      message: 'La respuesta de /users/me no trae email.',
    });
  }

  return {
    id,
    uuid: optionalString(o.uuid),
    email,
    username: optionalString(o.username),
    name: optionalString(o.name) ?? '',
    // Rol desconocido ⇒ `null` (fail-closed), nunca un rol por defecto.
    role: normalizePanelRole(o.role),
    plan: isUserPlan(o.plan) ? o.plan : undefined,
    isEmailVerified: o.isEmailVerified === true,
    lastLoginAt: optionalString(o.lastLoginAt),
    createdAt: optionalString(o.createdAt),
    updatedAt: optionalString(o.updatedAt),
  };
}

/** `GET /users/me` validado. */
export async function getCurrentUser(options?: HttpRequestOptions): Promise<CurrentUser> {
  const raw = await httpClient.get<unknown>('/users/me', options);
  return mapCurrentUser(raw);
}

/** `GET /users/me/email-verified` (self-service; ya no requiere ROOT). */
export async function getOwnEmailVerified(
  options?: HttpRequestOptions,
): Promise<{ email: string; isEmailVerified: boolean }> {
  const raw = await httpClient.get<{ email?: unknown; isEmailVerified?: unknown }>(
    '/users/me/email-verified',
    options,
  );
  return {
    email: typeof raw?.email === 'string' ? raw.email : '',
    isEmailVerified: raw?.isEmailVerified === true,
  };
}
