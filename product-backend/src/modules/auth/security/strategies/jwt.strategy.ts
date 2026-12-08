import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { JWT_ALGORITHM, getJwtSecret } from '../../domain/jwt.constants';
import { parseUserIdFromSub } from '../../domain/auth-payload.policy';
import { AuthPayload } from '../../contracts/auth-payload.interface';
import { UsersIntegration } from '../../integrations/users.integration';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly usersIntegration: UsersIntegration) {
    super({
      jwtFromRequest: (req: Request): string | null => {
        const fromCookie: unknown = req?.cookies?.['access_token'];
        if (typeof fromCookie === 'string') return fromCookie;
        return ExtractJwt.fromAuthHeaderAsBearerToken()(req);
      },
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
      algorithms: [JWT_ALGORITHM],
    });
  }

  /**
   * El payload firmado NO es autoritativo: se recarga el usuario en cada
   * petición para que un borrado, un bloqueo o una degradación de rol surtan
   * efecto de inmediato, sin esperar a que caduque el access token.
   */
  async validate(payload: AuthPayload): Promise<AuthPayload> {
    const userId = parseUserIdFromSub(payload?.sub);
    if (userId == null) {
      throw new UnauthorizedException('Sesión no válida');
    }

    // `null` = inexistente o borrado lógicamente (el cliente Prisma extendido
    // filtra los borrados de forma automática).
    const user = await this.usersIntegration.findAuthContextById(userId);
    if (!user) {
      throw new UnauthorizedException('Sesión no válida');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Sesión no válida');
    }

    return {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
  }
}
