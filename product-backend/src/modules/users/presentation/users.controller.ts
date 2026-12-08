import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RateLimit } from 'nestjs-rate-limiter';
import { CurrentUser } from '../../auth/security/decorators/current-user.decorator';
import { Public } from '../../auth/security/decorators/public.decorator';
import { JwtAuthGuard } from '../../auth/security/guards/jwt-auth.guard';
import { UsersService } from '../application/users.service';
import { ChangePasswordDto } from '../contracts/change-password.dto';
import { RequestEmailVerificationDto } from '../contracts/request-email-verification.dto';
import { UpdateOwnProfileDto } from '../contracts/update-own-profile.dto';
import { VerifyEmailDto } from '../contracts/verify-email.dto';

/**
 * Endpoints de usuario de self-service.
 *
 * La administración de usuarios de terceros vive SOLO en `RootController`
 * (`/root/users*`), que es la superficie que consume el panel ROOT. Aquí NO se
 * duplica: las rutas `:id` de administración que existían antes se eliminaron
 * porque repetían exactamente esa superficie con otro contrato de paginación
 * (`skip`/`take` vs `page`/`limit`) y otra validación de `:id`.
 *
 * Regla de oro: todo lo que opera sobre "mi cuenta" resuelve el id desde el JWT
 * (`/users/me/*`); nunca se acepta el id del recurso desde el cliente (eso era
 * el IDOR original).
 */
@Controller('users')
@ApiTags('users')
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ---------------------------------------------------------------
  // Self-service: el id SIEMPRE sale del JWT
  // ---------------------------------------------------------------

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getCurrentUser(@CurrentUser('sub') userId?: number) {
    const user = await this.usersService.findById(this.requireUserId(userId));
    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado');
    }
    return user;
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({
    summary: 'Actualiza el perfil propio (username, name, email)',
  })
  async updateOwnProfile(
    @Body() dto: UpdateOwnProfileDto,
    @CurrentUser('sub') userId?: number,
  ) {
    return await this.usersService.updateOwnProfile(
      this.requireUserId(userId),
      dto,
    );
  }

  @Patch('me/password')
  @UseGuards(JwtAuthGuard)
  @RateLimit({
    keyPrefix: 'users-change-password',
    points: 5,
    duration: 300,
    errorMessage:
      'Demasiados intentos de cambio de contraseña. Inténtalo más tarde.',
  })
  async updateOwnPassword(
    @Body() changePasswordDto: ChangePasswordDto,
    @CurrentUser('sub') userId?: number,
  ) {
    return await this.usersService.updatePassword(
      this.requireUserId(userId),
      changePasswordDto,
    );
  }

  @Delete('me')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Baja lógica de la propia cuenta' })
  async deleteOwnAccount(@CurrentUser('sub') userId?: number) {
    const id = this.requireUserId(userId);
    return await this.usersService.deleteUser(id, id, 'self-service');
  }

  @Get('me/email-verified')
  @UseGuards(JwtAuthGuard)
  async isOwnEmailVerified(@CurrentUser('sub') userId?: number) {
    const user = await this.usersService.findById(this.requireUserId(userId));
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }
    return { email: user.email, isEmailVerified: user.isEmailVerified };
  }

  // ---------------------------------------------------------------
  // Verificación de email (público + rate limit estricto)
  // ---------------------------------------------------------------

  @Post('request-email-verification')
  @Public()
  @RateLimit({
    keyPrefix: 'users-request-email-verification',
    points: 3,
    duration: 900,
    errorMessage:
      'Demasiadas solicitudes de verificación. Inténtalo más tarde.',
  })
  async requestEmailVerification(@Body() dto: RequestEmailVerificationDto) {
    await this.usersService.generateEmailVerificationCode(dto.email);
    return { message: 'Código de verificación enviado al correo.' };
  }

  @Post('verify-email')
  @Public()
  @RateLimit({
    keyPrefix: 'users-verify-email',
    points: 10,
    duration: 900,
    errorMessage: 'Demasiados intentos de verificación. Inténtalo más tarde.',
  })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    const valid = await this.usersService.validateEmailVerificationCode(
      dto.email,
      dto.code,
    );
    if (valid) {
      return { message: 'Correo verificado correctamente.' };
    }
    return { message: 'Código inválido o expirado.', error: true };
  }

  /** El id del actor siempre viene del JWT; si falta, la sesión no es válida. */
  private requireUserId(userId?: number): number {
    if (!userId || Number.isNaN(Number(userId))) {
      throw new UnauthorizedException('No autenticado');
    }
    return Number(userId);
  }
}
