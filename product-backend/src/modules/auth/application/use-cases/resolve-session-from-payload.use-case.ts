import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthPayload } from '../../contracts/auth-payload.interface';
import { parseUserIdFromSub } from '../../domain/auth-payload.policy';
import { UsersIntegration } from '../../integrations/users.integration';
import { LoginSessionUseCase } from './login-session.use-case';

@Injectable()
export class ResolveSessionFromPayloadUseCase {
  constructor(
    private readonly usersIntegration: UsersIntegration,
    private readonly loginSession: LoginSessionUseCase,
  ) {}

  async execute(authPayload: AuthPayload) {
    const userId = parseUserIdFromSub(authPayload.sub);
    if (userId == null) {
      throw new UnauthorizedException(
        'ID de usuario inválido en el payload de autenticación',
      );
    }
    // Una cuenta bloqueada o borrada no puede renovar sesión con un refresh
    // token emitido antes del bloqueo.
    const authContext = await this.usersIntegration.findAuthContextById(userId);
    if (!authContext) {
      return null;
    }
    if (authContext.lockedUntil && authContext.lockedUntil > new Date()) {
      return null;
    }

    const user = await this.usersIntegration.findById(userId);
    if (!user) {
      return null;
    }
    return this.loginSession.executeFromPayload(authPayload, user);
  }
}
