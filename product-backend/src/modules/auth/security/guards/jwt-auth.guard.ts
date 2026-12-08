import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { IS_PUBLIC_KEY, isPublicPath } from '../decorators/public.decorator';

/**
 * Guard JWT en modo "deny by default": registrado como `APP_GUARD` protege TODA
 * la aplicación salvo los handlers marcados con `@Public()` (o cuyo path esté
 * en `PUBLIC_PATH_PREFIXES`, para controladores de otros módulos que no podemos
 * decorar desde aquí, como `health`).
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    if (context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<Request>();
    if (isPublicPath(request?.originalUrl ?? request?.url)) return true;

    // Muchos controladores siguen declarando `@UseGuards(JwtAuthGuard)` a nivel
    // de ruta. Como el guard global ya validó el token contra BD, revalidar
    // duplicaría la consulta en cada petición: si `request.user` ya existe, la
    // autenticación se completó en este mismo request.
    if ((request as Request & { user?: unknown }).user) return true;

    return super.canActivate(context);
  }
}
