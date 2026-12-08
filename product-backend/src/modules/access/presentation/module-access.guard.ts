import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthPayload } from '../../auth/contracts/auth-payload.interface';
import { ModuleAccessService } from '../application/module-access.service';
import {
  REQUIRES_MODULE_KEY,
  type RequiresModuleMetadata,
} from './requires-module.decorator';

/**
 * Turns "this route belongs to module X" into an actual permission check.
 * It must run after the JWT guard: it needs `req.user`.
 */
@Injectable()
export class ModuleAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly moduleAccessService: ModuleAccessService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiresModuleMetadata>(
      REQUIRES_MODULE_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthPayload }>();
    const actor = request.user;
    if (!actor) {
      throw new UnauthorizedException();
    }

    await this.moduleAccessService.assertModuleAccess(
      actor.sub,
      actor.role,
      required.moduleId,
      required.minimum,
    );
    return true;
  }
}
