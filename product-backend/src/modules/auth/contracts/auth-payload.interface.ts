import type { UserRole } from '../domain/user-role.type';

export interface AuthPayload {
  sub: number;
  email: string;
  role: UserRole;
  companyId?: number;
  /**
   * Solo viaja firmado dentro del refresh token: recuerda si la sesión se
   * inició con "recordarme" para que `/auth/refresh` reemita con la misma
   * política en lugar de degradar la sesión a la expiración por defecto.
   */
  rememberMe?: boolean;
}
