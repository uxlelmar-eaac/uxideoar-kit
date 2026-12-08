import { ApiError, describeApiError } from '@/common/api/ApiError';
import { httpClient } from '@/common/api/HttpClient';

export type LoginPayload = {
  email: string;
  password: string;
  rememberMe?: boolean;
};

export type LoginSessionUser = {
  id: number;
  uuid: string;
  name: string | null;
  email: string;
  username?: string | null;
  role: string;
  isEmailVerified: boolean;
  createdAt: string;
  updatedAt: string;
};

/**
 * `POST /auth/login`.
 *
 * Rate limit del backend: 5 intentos / 5 min por IP. Al superarlo responde 429
 * (usa `messageFromLoginError` para el texto de usuario).
 *
 * Códigos relevantes tras el refactor del backend:
 *  - 401: credenciales inválidas O cuenta bloqueada (antes el bloqueo era 403).
 *  - 429: demasiados intentos.
 */
export async function postLogin(body: LoginPayload): Promise<{ user: LoginSessionUser }> {
  return httpClient.postPublic<{ user: LoginSessionUser }>('/auth/login', body);
}

/**
 * Mensaje de usuario para un fallo de login, con el `requestId` de correlación
 * cuando lo hay (permite localizar la petición exacta en los logs del backend).
 */
export function messageFromLoginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isRateLimited) {
      return describeApiError(
        error,
        'Demasiados intentos de inicio de sesión. Espera unos minutos.',
      );
    }
    if (error.statusCode === 401) {
      // El backend responde "Invalid credentials" a propósito para no enumerar
      // cuentas; ese texto en inglés no se le muestra a nadie.
      return 'Revisa tu correo y contraseña.';
    }
    return describeApiError(error);
  }
  return describeApiError(error, 'Revisa tu correo y contraseña.');
}
