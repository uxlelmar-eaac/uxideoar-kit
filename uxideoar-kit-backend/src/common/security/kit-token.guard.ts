import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { Request } from 'express';
import { KitError } from '../domain/kit-errors';
import { getSessionToken } from './kit-session-token';

/**
 * Guard global: toda ruta exige `X-Kit-Token` salvo las marcadas `@Public()`
 * (`GET /health`). La comparación es `timingSafeEqual` para no filtrar el
 * token por tiempo de respuesta. Defiende contra CSRF/DNS-rebinding desde un
 * sitio externo: sin el token aleatorio de la sesión, la API responde 401.
 */
export const IS_PUBLIC_KEY = 'kit-is-public';
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

@Injectable()
export class KitTokenGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const provided = headerToken(request);
    if (!provided) {
      throw new UnauthorizedException('Falta la cabecera X-Kit-Token.');
    }
    const expected = await getSessionToken();
    if (!constantTimeEquals(provided, expected)) {
      throw new UnauthorizedException('X-Kit-Token inválido.');
    }
    return true;
  }
}

const headerToken = (request: Request): string | undefined => {
  const raw = request.headers['x-kit-token'];
  return Array.isArray(raw) ? raw[0] : raw;
};

/** Comparación en tiempo constante; false si las longitudes difieren. */
export const constantTimeEquals = (a: string, b: string): boolean => {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
};

/** Helper de error para la CLI (mismo mensaje que la API). */
export const tokenRequiredError = (): KitError =>
  KitError.execution('Falta la cabecera X-Kit-Token.');
