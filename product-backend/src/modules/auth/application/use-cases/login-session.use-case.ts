import { Injectable } from '@nestjs/common';
import type { LoginSessionUser } from '../../../users/domain/user.interface';
import {
  JWT_REFRESH_REMEMBER_ME_EXPIRATION,
  getJwtRefreshExpiration,
} from '../../domain/jwt.constants';
import { toPublicSessionUser } from '../../domain/session-user.mapper';
import { AuthPayload } from '../../contracts/auth-payload.interface';
import { TokenService } from '../../infrastructure/token.service';
import { UsersIntegration } from '../../integrations/users.integration';

@Injectable()
export class LoginSessionUseCase {
  constructor(
    private readonly usersIntegration: UsersIntegration,
    private readonly tokenService: TokenService,
  ) {}

  async execute(user: LoginSessionUser, rememberMe: boolean = false) {
    await this.usersIntegration.updateUser(user.id, {
      lastLoginAt: new Date(),
    });
    await this.tokenService.revokeAllUserTokens(user.id);
    const refreshExpiration = rememberMe
      ? JWT_REFRESH_REMEMBER_ME_EXPIRATION
      : getJwtRefreshExpiration();
    const payload = this.buildPayload(user);
    const accessToken = this.tokenService.generateAccessToken(payload);
    // El flag `rememberMe` viaja SOLO en el refresh token: `/auth/refresh` lo
    // recupera firmado y reemite con la misma política.
    const refreshToken = this.tokenService.generateRefreshToken(
      { ...payload, rememberMe },
      refreshExpiration,
    );
    await this.tokenService.saveRefreshToken(
      user.id,
      refreshToken,
      refreshExpiration,
    );
    return {
      accessToken,
      refreshToken,
      user: toPublicSessionUser(user),
      rememberMe,
    };
  }

  /**
   * Reemisión desde un refresh token. El payload se reconstruye SIEMPRE a
   * partir del usuario fresco de BD: si el rol o el email cambiaron (o el rol
   * fue degradado), el token nuevo refleja el estado real, nunca el privilegio
   * congelado dentro del token antiguo.
   */
  async executeFromPayload(authPayload: AuthPayload, user: LoginSessionUser) {
    await this.usersIntegration.updateUser(user.id, {
      lastLoginAt: new Date(),
    });
    await this.tokenService.revokeAllUserTokens(user.id);
    // La política de "recordarme" del refresh token presentado se preserva: sin
    // esto, refrescar una sesión de 30 días la degradaba a la de 7 por defecto.
    const rememberMe = authPayload.rememberMe === true;
    const refreshExpiration = rememberMe
      ? JWT_REFRESH_REMEMBER_ME_EXPIRATION
      : getJwtRefreshExpiration();
    const payload = this.buildPayload(user);
    const accessToken = this.tokenService.generateAccessToken(payload);
    const refreshToken = this.tokenService.generateRefreshToken(
      { ...payload, rememberMe },
      refreshExpiration,
    );
    await this.tokenService.saveRefreshToken(
      user.id,
      refreshToken,
      refreshExpiration,
    );
    return {
      accessToken,
      refreshToken,
      user: toPublicSessionUser(user),
      rememberMe,
    };
  }

  /** Payload autoritativo: siempre derivado del usuario persistido. */
  private buildPayload(user: LoginSessionUser): AuthPayload {
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
  }
}
