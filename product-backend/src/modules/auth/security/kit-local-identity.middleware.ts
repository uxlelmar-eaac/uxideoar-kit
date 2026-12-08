import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { UsersIntegration } from '../../integrations/users.integration';
import type { AuthPayload } from '../../contracts/auth-payload.interface';
import { isKitLocalMode } from './kit-local-mode';

type RequestWithUser = Request & { user?: AuthPayload };

/**
 * En Kit local adjunta el usuario seed a `request.user` sin cookie/JWT.
 * `JwtAuthGuard` ya corta si `request.user` existe.
 */
@Injectable()
export class KitLocalIdentityMiddleware implements NestMiddleware {
  constructor(private readonly usersIntegration: UsersIntegration) {}

  async use(
    req: RequestWithUser,
    _res: Response,
    next: NextFunction,
  ): Promise<void> {
    if (!isKitLocalMode() || req.user) {
      next();
      return;
    }

    const email = process.env.SUR_SEED_EMAIL?.trim();
    if (!email) {
      next();
      return;
    }

    try {
      const listed = await this.usersIntegration.findByEmail(email);
      if (!listed) {
        next();
        return;
      }
      const auth = await this.usersIntegration.findAuthContextById(listed.id);
      if (!auth || (auth.lockedUntil && auth.lockedUntil > new Date())) {
        next();
        return;
      }
      req.user = {
        sub: auth.id,
        email: auth.email,
        role: auth.role,
      };
    } catch {
      // Seed aún no disponible (migraciones): el guard sigue deny-by-default.
    }
    next();
  }
}
