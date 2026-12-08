import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthPayload } from '../../contracts/auth-payload.interface';

interface RequestWithUser extends Request {
  user?: AuthPayload | { user?: AuthPayload };
}

function extractPayload(
  user: RequestWithUser['user'],
): AuthPayload | undefined {
  if (!user) return undefined;
  if ('sub' in user) return user;
  if ('user' in user && user.user) return user.user;
  return undefined;
}

/**
 * Inyecta el `AuthPayload` del usuario autenticado.
 * Con `@CurrentUser('sub')` devuelve solo ese campo (p. ej. el id del actor).
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    const payload = extractPayload(request.user);
    if (!payload) return undefined;
    return data ? payload[data] : payload;
  },
);
