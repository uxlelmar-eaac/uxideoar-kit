import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { AuthPayload } from '../../contracts/auth-payload.interface';
import {
  LoginResult,
  RequestWithUser,
} from '../../contracts/request-with-user.interface';
import { UserRole } from '../../domain/user-role.type';

/**
 * Guard de autorización por rol. Registrado como `APP_GUARD` global: es
 * permisivo por defecto (si el handler no declara `@Roles(...)` deja pasar) y
 * solo exige rol donde se ha declarado explícitamente.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    // Sin `@Roles` declarados no hay restricción de rol que aplicar.
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const { user } = request;

    let userRole: UserRole | undefined;

    if (this.isLoginResult(user)) {
      userRole = user.user?.role;
    } else if (this.isAuthPayload(user)) {
      userRole = user.role;
    }

    if (!userRole) {
      throw new ForbiddenException('No se pudo determinar el rol del usuario.');
    }

    const allowed = requiredRoles.includes(userRole);
    return allowed;
  }

  private isLoginResult(user: unknown): user is LoginResult {
    return (
      !!user &&
      typeof user === 'object' &&
      'accessToken' in user &&
      'refreshToken' in user &&
      'user' in user
    );
  }

  private isAuthPayload(user: unknown): user is AuthPayload {
    return (
      !!user &&
      typeof user === 'object' &&
      'sub' in user &&
      'email' in user &&
      'role' in user
    );
  }
}
