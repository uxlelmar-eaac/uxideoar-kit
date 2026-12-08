import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { RefreshToken } from '@prisma/client';
import type { StringValue } from 'ms';
import { PrismaService } from '../../../common/infrastructure/database/prisma.service';
import {
  JWT_ALGORITHM,
  getJwtExpiration,
  getJwtRefreshExpiration,
  getJwtRefreshSecret,
  getJwtSecret,
} from '../domain/jwt.constants';
import { AuthPayload } from '../contracts/auth-payload.interface';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  generateAccessToken(payload: AuthPayload): string {
    const {
      exp: _exp,
      iat: _iat,
      nbf: _nbf,
      ...rest
    } = payload as AuthPayload & {
      exp?: number;
      iat?: number;
      nbf?: number;
    };
    return this.jwtService.sign(rest, {
      secret: getJwtSecret(),
      expiresIn: getJwtExpiration(),
      algorithm: JWT_ALGORITHM,
    });
  }

  generateRefreshToken(payload: AuthPayload, expiresIn?: StringValue): string {
    const {
      exp: _exp,
      iat: _iat,
      nbf: _nbf,
      ...rest
    } = payload as AuthPayload & {
      exp?: number;
      iat?: number;
      nbf?: number;
    };
    return this.jwtService.sign(rest, {
      secret: getJwtRefreshSecret(),
      expiresIn: expiresIn || getJwtRefreshExpiration(),
      algorithm: JWT_ALGORITHM,
    });
  }

  verifyAccessToken(token: string): AuthPayload {
    return this.jwtService.verify(token, {
      secret: getJwtSecret(),
      algorithms: [JWT_ALGORITHM],
    });
  }

  verifyRefreshToken(token: string): AuthPayload {
    return this.jwtService.verify(token, {
      secret: getJwtRefreshSecret(),
      algorithms: [JWT_ALGORITHM],
    });
  }

  /** Hash determinístico (SHA-256) del refresh token: en BD nunca se guarda el token en claro. */
  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  /** Código de Prisma para violación de restricción única. */
  private isUniqueConstraintError(error: unknown): boolean {
    return (
      !!error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'P2002'
    );
  }

  /**
   * Persiste el hash del refresh token.
   *
   * Un `P2002` significa que ya existe una fila con ese hash (el token es
   * idempotente), así que se devuelve la existente. CUALQUIER otro error se
   * propaga: antes se devolvía `null` en silencio y el login terminaba con un
   * access token sin refresh token asociado, sin log ni excepción.
   */
  async saveRefreshToken(
    userId: number,
    token: string,
    expiresIn: string,
  ): Promise<RefreshToken | null> {
    const expiresAt = this.addToDate(
      new Date(),
      this.parseExpiresIn(expiresIn),
    );
    const tokenHash = this.hashToken(token);
    try {
      return await this.prisma.refreshToken.create({
        data: {
          tokenHash,
          createdAt: new Date(),
          expiresAt,
          revoked: false,
          userId,
        },
      });
    } catch (error: unknown) {
      if (this.isUniqueConstraintError(error)) {
        return await this.prisma.refreshToken.findUnique({
          where: { tokenHash },
        });
      }
      throw error;
    }
  }

  async findRefreshToken(token: string): Promise<RefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashToken(token) },
    });
  }

  async revokeRefreshToken(token: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashToken(token) },
      data: { revoked: true },
    });
  }

  async revokeAllUserTokens(userId: number): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }

  async isRefreshTokenValid(token: string): Promise<boolean> {
    const dbToken = await this.findRefreshToken(token);
    if (!dbToken || dbToken.revoked) return false;
    if (dbToken.expiresAt < new Date()) return false;
    return true;
  }

  private parseExpiresIn(expiresIn: string): { [key: string]: number } {
    const match = expiresIn.match(/^(\d+)([smhd])$/);
    if (!match) throw new Error('Formato de expiración inválido');
    const value = parseInt(match[1], 10);
    const unit = match[2];
    switch (unit) {
      case 's':
        return { seconds: value };
      case 'm':
        return { minutes: value };
      case 'h':
        return { hours: value };
      case 'd':
        return { days: value };
      default:
        throw new Error('Unidad de expiración inválida');
    }
  }

  private addToDate(date: Date, duration: { [key: string]: number }): Date {
    const result = new Date(date);
    if (duration.seconds)
      result.setSeconds(result.getSeconds() + duration.seconds);
    if (duration.minutes)
      result.setMinutes(result.getMinutes() + duration.minutes);
    if (duration.hours) result.setHours(result.getHours() + duration.hours);
    if (duration.days) result.setDate(result.getDate() + duration.days);
    return result;
  }
}
